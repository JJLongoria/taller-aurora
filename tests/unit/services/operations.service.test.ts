import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MaterialService } from 'src/app/services/material.service';
import { OperationsService } from 'src/app/services/operations.service';
import { OrderService } from 'src/app/services/order.service';
import { ProductService } from 'src/app/services/product.service';
import { PurchaseService } from 'src/app/services/purchase.service';
import { SaleService } from 'src/app/services/sale.service';
import { SettingsService } from 'src/app/services/settings.service';
import { ToolService } from 'src/app/services/tool.service';
import { material, order, product, purchase, sale, tool, variant } from '../domain/factories';

type Db = Record<string, unknown[]>;

/** IPC falso con una «base de datos» en memoria por canal. Lo guardado se puede consultar en `db`. */
function fakeIpc(initial: Db, failing: string[] = []) {
  const db: Db = JSON.parse(JSON.stringify(initial));
  const saves: string[] = [];
  return {
    db,
    saves,
    invoke: vi.fn((channel: string, data?: unknown[]) => {
      const name = channel.replace(/^(load|save)/, '');
      if (channel.startsWith('load')) {
        return failing.includes(name) ? Promise.reject(new Error('dañado')) : Promise.resolve(JSON.parse(JSON.stringify(db[name] ?? [])));
      }
      saves.push(name);
      db[name] = JSON.parse(JSON.stringify(data));
      return Promise.resolve();
    }),
  };
}

async function setup(initial: Db, failing: string[] = []) {
  const ipc = fakeIpc(initial, failing);
  const notifications = { error: vi.fn(), success: vi.fn(), info: vi.fn() } as any;
  const materials = new MaterialService(ipc as any, notifications);
  const tools = new ToolService(ipc as any, notifications);
  const settings = new SettingsService(ipc as any, notifications);
  const products = new ProductService(ipc as any, notifications, materials, tools, settings);
  const purchases = new PurchaseService(ipc as any, notifications);
  const sales = new SaleService(ipc as any, notifications);
  const orders = new OrderService(ipc as any, notifications);
  const services = { materials, tools, settings, products, purchases, sales, orders };
  await Promise.all(Object.values(services).map((service) =>
    service.isDataLoaded ? undefined : new Promise((resolve) => service.onLoad.subscribe(resolve))));
  const ops = new OperationsService(materials, tools, products, purchases, sales, orders);
  ipc.saves.length = 0;
  return { ipc, ops, ...services };
}

const saved = <T>(ipc: ReturnType<typeof fakeIpc>, channel: string) => ipc.db[channel] as T[];

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('compras', () => {
  const resin = material({ id: 'resina', quantity: 200, lowPrice: 0, highPrice: 0 });

  it('una compra nueva suma stock y pone precios al material (L1, L9)', async () => {
    const { ipc, ops } = await setup({ Materials: [resin] });
    ops.savePurchase(purchase({ id: '', materialIds: ['resina'], quantity: 1, scale: 'kg', totalPrice: 25 }));
    expect(saved<any>(ipc, 'Materials')[0]).toMatchObject({ quantity: 1200, lowPrice: 0.025, highPrice: 0.025 });
    expect(saved<any>(ipc, 'Purchases')).toHaveLength(1);
  });

  it('editar la cantidad solo aplica la diferencia', async () => {
    const before = purchase({ id: 'c1', materialIds: ['resina'], quantity: 1, scale: 'kg', totalPrice: 25 });
    const { ipc, ops } = await setup({ Materials: [{ ...resin, quantity: 1200 }], Purchases: [before] });
    ops.savePurchase({ ...before, quantity: 1.5 }, before);
    expect(saved<any>(ipc, 'Materials')[0].quantity).toBe(1700);
    expect(saved<any>(ipc, 'Purchases')).toHaveLength(1);
  });

  it('borrar una compra resta lo que sumó y recalcula los precios (L5, L9)', async () => {
    const cheap = purchase({ id: 'c1', materialIds: ['resina'], quantity: 1, scale: 'kg', totalPrice: 20 });
    const expensive = purchase({ id: 'c2', materialIds: ['resina'], quantity: 1, scale: 'kg', totalPrice: 25 });
    const { ipc, ops } = await setup({
      Materials: [{ ...resin, quantity: 2200, lowPrice: 0.02, highPrice: 0.025 }],
      Purchases: [cheap, expensive],
    });
    ops.deletePurchase('c2');
    expect(saved<any>(ipc, 'Materials')[0]).toMatchObject({ quantity: 1200, lowPrice: 0.02, highPrice: 0.02 });
    expect(saved<any>(ipc, 'Purchases').map((p) => p.id)).toEqual(['c1']);
  });

  it('una compra marcada «no actualizar precio» no toca los precios escritos a mano', async () => {
    const { ipc, ops } = await setup({ Materials: [{ ...resin, lowPrice: 0.5, highPrice: 0.5 }] });
    ops.savePurchase(purchase({ id: '', materialIds: ['resina'], quantity: 100, totalPrice: 1, updateMaterialsPrice: false }));
    expect(saved<any>(ipc, 'Materials')[0]).toMatchObject({ quantity: 300, lowPrice: 0.5, highPrice: 0.5 });
  });

  it('modifica el mismo objeto que tiene abierta la pantalla, no una copia', async () => {
    const { ops, materials } = await setup({ Materials: [resin] });
    const openInPage = materials.findById('resina');
    ops.savePurchase(purchase({ id: '', materialIds: ['resina'], quantity: 50, totalPrice: 1 }));
    expect(openInPage.quantity).toBe(250);
  });
});

describe('producción', () => {
  const db = () => ({
    Materials: [material({ id: 'resina', name: 'Resina', quantity: 100 })],
    Tools: [tool({ id: 'molde', uses: 0, amortizationUses: 100 })],
    Products: [product({
      id: 'p',
      variants: [variant({ id: 'v', unitsProduced: 1, materials: [{ materialId: 'resina', scale: 'g', quantity: 30, normalizedQuantity: 30 }], tools: ['molde'] })],
    })],
  });

  it('gasta material, suma usos y unidades producidas, y lo guarda', async () => {
    const { ipc, ops } = await setup(db());
    const plan = ops.registerProduction([{ productId: 'p', variantId: 'v', units: 2 }]);
    expect(plan.shortfalls).toEqual([]);
    expect(saved<any>(ipc, 'Materials')[0].quantity).toBe(40);
    expect(saved<any>(ipc, 'Tools')[0].uses).toBe(2);
    expect(saved<any>(ipc, 'Products')[0].variants[0].unitsProduced).toBe(3);
  });

  it('planificar no cambia nada (sirve para avisar antes)', async () => {
    const { ipc, ops } = await setup(db());
    const plan = ops.planProduction([{ productId: 'p', variantId: 'v', units: 4 }]);
    expect(plan.shortfalls).toEqual([{ materialId: 'resina', name: 'Resina', available: 100, requested: 120 }]);
    expect(ipc.saves).toEqual([]);
  });
});

describe('ventas y encargos: unidades vendidas siempre cuadradas', () => {
  const db = () => ({
    Products: [product({ id: 'p', variants: [variant({ id: 'a' }), variant({ id: 'b' })] })],
  });
  const line = (variantId: string, units: number) => ({ product: 'p', productVariant: variantId, units, price: 10, unitPrice: 10, profit: 0 });

  it('una venta con varios productos suma en cada variante (L3, L4)', async () => {
    const { ipc, ops } = await setup(db());
    ops.saveSale(sale({ id: '', products: [line('a', 2), line('b', 1)] }), true);
    expect(saved<any>(ipc, 'Products')[0].variants.map((v: any) => v.unitsSold)).toEqual([2, 1]);
  });

  it('editar y borrar una venta corrigen las unidades (L4, L5)', async () => {
    const { ipc, ops, sales } = await setup(db());
    const created = ops.saveSale(sale({ id: '', products: [line('a', 2)] }), true);
    ops.saveSale({ ...created, products: [line('a', 5)] }, false);
    expect(saved<any>(ipc, 'Products')[0].variants[0].unitsSold).toBe(5);
    ops.deleteSale(created.id);
    expect(sales.getAll()).toEqual([]);
    expect(saved<any>(ipc, 'Products')[0].variants[0].unitsSold).toBe(0);
  });

  it('un encargo marcado como pagado desde el formulario cuenta como vendido (L11)', async () => {
    const { ipc, ops } = await setup(db());
    ops.saveOrder(order({ id: '', paid: true, paidment: 30, estimatedCostPrice: 10, products: [{ productId: 'p', productVariantId: 'b', quantity: 3 }] }), true);
    expect(saved<any>(ipc, 'Products')[0].variants[1].unitsSold).toBe(3);
    expect(saved<any>(ipc, 'Orders')[0].profit).toBe(20);
  });

  it('entregar un encargo lo cobra y puede descontar los materiales, solo una vez (L11)', async () => {
    const { ipc, ops } = await setup({
      Materials: [material({ id: 'resina', quantity: 100 })],
      Products: [product({ id: 'p', variants: [variant({ id: 'a', materials: [{ materialId: 'resina', scale: 'g', quantity: 10, normalizedQuantity: 10 }] })] })],
      Orders: [order({ id: 'o', estimatedCostPrice: 5, products: [{ productId: 'p', productVariantId: 'a', quantity: 2 }] })],
    });
    const delivery = { paidment: 25, deliveryDate: new Date(2026, 11, 18), registerProduction: true };
    ops.deliverOrder('o', delivery);
    ops.deliverOrder('o', delivery);
    expect(saved<any>(ipc, 'Materials')[0].quantity).toBe(80);
    expect(saved<any>(ipc, 'Orders')[0]).toMatchObject({ paid: true, paidment: 25, profit: 20, productionRegistered: true });
    expect(saved<any>(ipc, 'Products')[0].variants[0]).toMatchObject({ unitsSold: 2, unitsProduced: 2 });
  });

  it('al arrancar corrige las unidades vendidas de los datos antiguos', async () => {
    const { ipc, ops } = await setup({
      Products: [product({ id: 'p', variants: [variant({ id: 'a', unitsSold: 7 })] })],
      Sales: [sale({ id: 's', products: [line('a', 2)] })],
    });
    await ops.start();
    expect(saved<any>(ipc, 'Products')[0].variants[0].unitsSold).toBe(2);
  });

  it('si las ventas no se pudieron leer, no toca las unidades vendidas', async () => {
    const { ipc, ops } = await setup({
      Products: [product({ id: 'p', variants: [variant({ id: 'a', unitsSold: 7 })] })],
    }, ['Sales']);
    expect(ops.syncUnitsSold()).toBe(0);
    expect(ipc.saves).toEqual([]);
  });
});

describe('dónde se usa un material o una herramienta', () => {
  it('lista los productos que lo llevan', async () => {
    const { ops } = await setup({
      Products: [
        product({ id: 'p1', variants: [variant({ id: 'a', materials: [{ materialId: 'resina', scale: 'g', quantity: 1 }], tools: ['molde'] })] }),
        product({ id: 'p2', variants: [variant({ id: 'b' })] }),
      ],
    });
    expect(ops.productsUsingMaterial('resina').map((p) => p.id)).toEqual(['p1']);
    expect(ops.productsUsingTool('molde').map((p) => p.id)).toEqual(['p1']);
    expect(ops.productsUsingTool('otra')).toEqual([]);
  });
});

describe('precios con los ajustes guardados (L19)', () => {
  it('el PVP usa el % de imprevistos y el multiplicador de los ajustes', async () => {
    const { products, settings } = await setup({
      Materials: [material({ id: 'resina', highPrice: 0.1 })],
      Settings: [{ id: 'ajustes', pricing: { contingencyPercent: 20, markup: 2 } }],
    });
    const v = variant({ id: 'v', materials: [{ materialId: 'resina', scale: 'g', quantity: 100, normalizedQuantity: 100 }] });
    expect(products.variantPricing(v)).toMatchObject({ cost: 10, estimatedCost: 12, suggestedPrice: 24 });
    await settings.savePricing({ contingencyPercent: 10, markup: 3 });
    expect(products.calculateVariantPrice(v)).toBe(33);
  });
});
