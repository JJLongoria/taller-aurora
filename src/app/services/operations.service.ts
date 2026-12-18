import { Injectable } from '@angular/core';
import { planProduction, ProductionItem, ProductionPlan } from 'src/libs/domain/production';
import { materialPriceRange, purchaseStockDelta } from 'src/libs/domain/purchases';
import { orderLines, orderProfit, unitsSoldUpdates } from 'src/libs/domain/sales';
import { applyStockChanges } from 'src/libs/domain/stock';
import { IMaterial } from 'src/libs/types/material.interface';
import { IOrder } from 'src/libs/types/order.interface';
import { IProduct, IProductVariant } from 'src/libs/types/product.interface';
import { IPurchase } from 'src/libs/types/purchase.interface';
import { ISale } from 'src/libs/types/sale.interface';
import { ITool } from 'src/libs/types/tool.interface';
import { BaseDataService } from './base-data.service';
import { ChangeRef, DataStoreService } from './data-store.service';
import { MaterialService } from './material.service';
import { OrderService } from './order.service';
import { ProductService } from './product.service';
import { PurchaseService } from './purchase.service';
import { SaleService } from './sale.service';
import { ToolService } from './tool.service';

export interface ProductionRequest {
  productId: string;
  variantId: string;
  units: number;
}

export interface DeliveryData {
  paidment: number;
  deliveryDate: Date;
  /** Descontar del almacén los materiales de las piezas (si no se hizo ya con «Añadir producción»). */
  registerProduction: boolean;
}

/**
 * Operaciones que tocan varias listas a la vez: compras, producción, ventas y encargos.
 *
 * Toda la lógica de números está en `src/libs/domain` (probada); aquí solo se aplica a los datos.
 * - Cada operación se guarda en **una sola transacción**: o se guarda entera o no se guarda nada
 *   (y entonces las listas vuelven a quedar como estaban guardadas).
 * - Devuelven una promesa con el resultado cuando se ha guardado, o `undefined` si no se ha guardado
 *   (el aviso de error ya lo da `DataStoreService`).
 * - Los cambios se escriben **sobre los mismos objetos** que ya tienen abiertas las pantallas,
 *   para que ninguna se quede con una copia desfasada y la guarde encima después.
 */
@Injectable({
  providedIn: 'root'
})
export class OperationsService {

  constructor(
    private readonly store: DataStoreService,
    private readonly materialService: MaterialService,
    private readonly toolService: ToolService,
    private readonly productService: ProductService,
    private readonly purchaseService: PurchaseService,
    private readonly saleService: SaleService,
    private readonly orderService: OrderService,
  ) { }

  /** Al arrancar: cuadra las unidades vendidas con las ventas y encargos (arregla los datos de la versión antigua). */
  async start(): Promise<void> {
    await this.whenLoaded([this.productService, this.saleService, this.orderService]);
    await this.syncUnitsSold();
  }

  // ---------------------------------------------------------------- Compras

  /** Guarda una compra nueva (`previous` vacío) o editada, y ajusta el stock y los precios de sus materiales. */
  savePurchase(purchase: IPurchase, previous?: IPurchase): Promise<IPurchase | undefined> {
    return this.store.transaction((tx) => {
      if (previous?.id) {
        purchase.id = previous.id;
        this.purchaseService.updateById(previous.id, purchase);
      } else {
        this.purchaseService.createOne(purchase);
      }
      tx.describe({ reason: 'compra', ref: purchaseRef(purchase) });
      this.updateMaterialsForPurchase(previous, purchase);
      return purchase;
    });
  }

  /** Borra una compra y deshace lo que sumó al stock (L5). */
  deletePurchase(purchaseId: string): Promise<IPurchase | undefined> {
    const purchase = this.purchaseService.findById(purchaseId);
    if (!purchase) {
      return Promise.resolve(undefined);
    }
    return this.store.transaction((tx) => {
      tx.describe({ reason: 'compra-borrada', ref: purchaseRef(purchase) });
      this.purchaseService.deleteById(purchaseId);
      this.updateMaterialsForPurchase(purchase, undefined);
      return purchase;
    });
  }

  private updateMaterialsForPurchase(before: IPurchase | undefined, after: IPurchase | undefined) {
    const changes = new Map<string, Partial<IMaterial>>();
    const stock = applyStockChanges(this.materialService.getAll(), purchaseStockDelta(before, after));
    for (const update of stock.updates) {
      merge(changes, update.id, { quantity: update.quantity });
    }
    if (before?.updateMaterialsPrice || after?.updateMaterialsPrice) {
      const purchases = this.purchaseService.getAll();
      const affected = new Set([...(before?.materialIds ?? []), ...(after?.materialIds ?? [])]);
      for (const materialId of affected) {
        const range = materialPriceRange(materialId, purchases);
        const material = this.materialService.findById(materialId);
        if (range && material && (material.lowPrice !== range.lowPrice || material.highPrice !== range.highPrice)) {
          merge(changes, materialId, range);
        }
      }
    }
    this.patch(this.materialService, changes);
  }

  // ---------------------------------------------------------------- Producción

  /** Qué pasaría al fabricar estas piezas (para avisar antes de faltas de stock o materiales borrados). */
  planProduction(requests: readonly ProductionRequest[]): ProductionPlan {
    return planProduction(this.productionItems(requests), this.materialService.getAll(), this.toolService.getAll());
  }

  /** Registra piezas fabricadas: gasta materiales, suma usos de herramientas y unidades producidas. */
  registerProduction(requests: readonly ProductionRequest[]): Promise<ProductionPlan | undefined> {
    return this.store.transaction((tx) => {
      tx.describe({ reason: 'produccion', ref: this.productionRef(requests) });
      return this.applyProduction(requests);
    });
  }

  private applyProduction(requests: readonly ProductionRequest[]): ProductionPlan {
    const plan = this.planProduction(requests);
    this.patch(this.materialService, new Map(plan.updates.map((update) => [update.id, { quantity: update.quantity }])));
    this.patch(this.toolService, new Map(plan.toolUpdates.map((update): [string, Partial<ITool>] =>
      [update.id, { uses: update.uses, amortized: update.amortized }])));
    this.patchVariants(plan.variantUpdates.map(({ productId, variantId, unitsProduced }) =>
      ({ productId, variantId, changes: { unitsProduced } })));
    return plan;
  }

  private productionItems(requests: readonly ProductionRequest[]): ProductionItem[] {
    const items: ProductionItem[] = [];
    for (const request of requests) {
      const variant = this.findVariant(request.productId, request.variantId);
      if (variant) {
        items.push({ productId: request.productId, variant, units: request.units });
      }
    }
    return items;
  }

  /** «Pendientes · Gota azul ×3», para los movimientos del almacén. */
  private productionRef(requests: readonly ProductionRequest[]): ChangeRef | undefined {
    const first = requests[0];
    if (!first) {
      return undefined;
    }
    const label = requests.map((request) => {
      const product = this.productService.findById(request.productId);
      const variant = this.findVariant(request.productId, request.variantId);
      return `${[product?.name, variant?.name].filter(Boolean).join(' · ')} ×${request.units}`;
    }).join(', ');
    return { collection: 'products', id: first.productId, label };
  }

  // ---------------------------------------------------------------- Ventas

  saveSale(sale: ISale, isNew: boolean): Promise<ISale | undefined> {
    return this.store.transaction(() => {
      if (isNew || !sale.id) {
        this.saleService.createOne(sale);
      } else {
        this.saleService.updateById(sale.id, sale);
      }
      this.applyUnitsSold();
      return sale;
    });
  }

  deleteSale(saleId: string): Promise<ISale | undefined> {
    return this.store.transaction(() => {
      const sale = this.saleService.deleteById(saleId);
      this.applyUnitsSold();
      return sale;
    });
  }

  // ---------------------------------------------------------------- Encargos

  saveOrder(order: IOrder, isNew: boolean): Promise<IOrder | undefined> {
    return this.store.transaction(() => {
      if (order.paid) {
        order.profit = orderProfit(order);
      }
      if (isNew || !order.id) {
        this.orderService.createOne(order);
      } else {
        this.orderService.updateById(order.id, order);
      }
      this.applyUnitsSold();
      return order;
    });
  }

  deleteOrder(orderId: string): Promise<IOrder | undefined> {
    return this.store.transaction(() => {
      const order = this.orderService.deleteById(orderId);
      this.applyUnitsSold();
      return order;
    });
  }

  /** Qué gastaría registrar como producción las piezas de un encargo. */
  planOrderProduction(order: IOrder): ProductionPlan {
    return this.planProduction(orderLines(order));
  }

  /** Marca un encargo como entregado y cobrado; opcionalmente descuenta los materiales de sus piezas (L11). */
  deliverOrder(orderId: string, delivery: DeliveryData): Promise<{ order: IOrder; production?: ProductionPlan } | undefined> {
    const order = this.orderService.findById(orderId);
    if (!order) {
      return Promise.resolve(undefined);
    }
    return this.store.transaction((tx) => {
      tx.describe({ reason: 'encargo', ref: { collection: 'orders', id: order.id, label: order.name } });
      let production: ProductionPlan | undefined;
      if (delivery.registerProduction && !order.productionRegistered) {
        production = this.applyProduction(orderLines(order));
        order.productionRegistered = true;
      }
      order.paidment = delivery.paidment;
      order.deliveryDate = delivery.deliveryDate;
      order.paid = true;
      order.profit = orderProfit(order);
      this.orderService.updateById(order.id, order);
      this.applyUnitsSold();
      return { order, production };
    });
  }

  // ---------------------------------------------------------------- Unidades vendidas

  /**
   * Recalcula las unidades vendidas de todas las variantes desde las ventas y los encargos pagados.
   * No hace nada si alguna de esas listas no se pudo leer (se pondrían a 0 por error).
   * @returns cuántas variantes han cambiado
   */
  syncUnitsSold(): Promise<number | undefined> {
    return this.store.transaction(() => this.applyUnitsSold());
  }

  private applyUnitsSold(): number {
    const sources = [this.productService, this.saleService, this.orderService];
    if (sources.some((service) => !service.isDataLoaded || service.loadFailed)) {
      return 0;
    }
    const updates = unitsSoldUpdates(this.productService.getAll(), this.saleService.getAll(), this.orderService.getAll());
    this.patchVariants(updates.map(({ productId, variantId, unitsSold }) => ({ productId, variantId, changes: { unitsSold } })));
    return updates.length;
  }

  // ---------------------------------------------------------------- Dónde se usa

  /** Productos con alguna variante que lleva este material. */
  productsUsingMaterial(materialId: string): IProduct[] {
    return this.productService.getAll().filter((product) =>
      (product.variants ?? []).some((variant) => (variant.materials ?? []).some((line) => line.materialId === materialId)));
  }

  /** Productos con alguna variante que usa esta herramienta. */
  productsUsingTool(toolId: string): IProduct[] {
    return this.productService.getAll().filter((product) =>
      (product.variants ?? []).some((variant) => (variant.tools ?? []).includes(toolId)));
  }

  // ---------------------------------------------------------------- Utilidades

  private findVariant(productId: string, variantId: string): IProductVariant | undefined {
    return this.productService.findById(productId)?.variants?.find((variant) => variant.id === variantId);
  }

  /** Aplica los cambios sobre los objetos de la lista y los guarda. */
  private patch<T extends { id: string }>(service: BaseDataService<T>, changes: Map<string, Partial<T>>): void {
    const changed: T[] = [];
    for (const [id, values] of changes) {
      const item = service.findById(id);
      if (item) {
        Object.assign(item, values);
        changed.push(item);
      }
    }
    if (changed.length > 0) {
      service.saveItems(changed);
    }
  }

  private patchVariants(changes: { productId: string; variantId: string; changes: Partial<IProductVariant> }[]): void {
    const changed = new Set<IProduct>();
    for (const change of changes) {
      const product = this.productService.findById(change.productId);
      const variant = product?.variants?.find((item) => item.id === change.variantId);
      if (product && variant) {
        Object.assign(variant, change.changes);
        changed.add(product);
      }
    }
    if (changed.size > 0) {
      this.productService.saveItems([...changed]);
    }
  }

  private whenLoaded(services: BaseDataService<any>[]): Promise<void> {
    return Promise.all(services.map((service) => service.isDataLoaded
      ? Promise.resolve()
      : new Promise<void>((resolve) => service.onLoad.subscribe(() => resolve())))).then(() => undefined);
  }
}

function purchaseRef(purchase: IPurchase): ChangeRef {
  return { collection: 'purchases', id: purchase.id, label: purchase.name };
}

function merge<T>(changes: Map<string, Partial<T>>, id: string, values: Partial<T>) {
  changes.set(id, { ...(changes.get(id) ?? {}), ...values });
}
