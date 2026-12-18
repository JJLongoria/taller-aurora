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
import { dataStore, Db, FakeIpc, fakeIpc, fakeNotifications, loaded } from './fake-ipc';

async function setup(initial: Db, unreadable: string[] = []) {
  const ipc = fakeIpc(initial, { unreadable });
  const notifications = fakeNotifications();
  const store = dataStore(ipc, notifications);
  const materials = new MaterialService(store, notifications as any);
  const tools = new ToolService(store, notifications as any);
  const settings = new SettingsService(store, notifications as any);
  const products = new ProductService(store, notifications as any, materials, tools, settings);
  const purchases = new PurchaseService(store, notifications as any);
  const sales = new SaleService(store, notifications as any);
  const orders = new OrderService(store, notifications as any);
  const services = { materials, tools, settings, products, purchases, sales, orders };
  await Promise.all(Object.values(services).map(loaded));
  const ops = new OperationsService(store, materials, tools, products, purchases, sales, orders);
  return { ipc, ops, store, notifications, ...services };
}

const saved = <T = any>(ipc: FakeIpc, collection: string) => (ipc.db[collection] ?? []) as T[];

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('compras', () => {
  const resin = material({ id: 'resina', quantity: 200, lowPrice: 0, highPrice: 0 });

  it('una compra nueva suma stock y pone precios al material (L1, L9)', async () => {
    const { ipc, ops } = await setup({ materials: [resin] });
    await ops.savePurchase(purchase({ id: '', materialIds: ['resina'], quantity: 1, scale: 'kg', totalPrice: 25 }));
    expect(saved(ipc, 'materials')[0]).toMatchObject({ quantity: 1200, lowPrice: 0.025, highPrice: 0.025 });
    expect(saved(ipc, 'purchases')).toHaveLength(1);
  });

  it('la compra y el cambio de stock se guardan juntos, en una sola transacción con su motivo', async () => {
    const { ipc, ops } = await setup({ materials: [resin] });
    const created = await ops.savePurchase(purchase({ id: '', materialIds: ['resina'], quantity: 1, scale: 'kg', totalPrice: 25 }));
    expect(ipc.changeSets).toHaveLength(1);
    const [changeSet] = ipc.changeSets;
    expect(Object.keys(changeSet.collections).sort()).toEqual(['materials', 'purchases']);
    expect(changeSet).toMatchObject({ reason: 'compra', ref: { collection: 'purchases', id: created!.id, label: created!.name } });
  });

  it('editar la cantidad solo aplica la diferencia', async () => {
    const before = purchase({ id: 'c1', materialIds: ['resina'], quantity: 1, scale: 'kg', totalPrice: 25 });
    const { ipc, ops } = await setup({ materials: [{ ...resin, quantity: 1200 }], purchases: [before] });
    await ops.savePurchase({ ...before, quantity: 1.5 }, before);
    expect(saved(ipc, 'materials')[0].quantity).toBe(1700);
    expect(saved(ipc, 'purchases')).toHaveLength(1);
  });

  it('borrar una compra resta lo que sumó y recalcula los precios (L5, L9)', async () => {
    const cheap = purchase({ id: 'c1', materialIds: ['resina'], quantity: 1, scale: 'kg', totalPrice: 20 });
    const expensive = purchase({ id: 'c2', materialIds: ['resina'], quantity: 1, scale: 'kg', totalPrice: 25 });
    const { ipc, ops } = await setup({
      materials: [{ ...resin, quantity: 2200, lowPrice: 0.02, highPrice: 0.025 }],
      purchases: [cheap, expensive],
    });
    await ops.deletePurchase('c2');
    expect(saved(ipc, 'materials')[0]).toMatchObject({ quantity: 1200, lowPrice: 0.02, highPrice: 0.02 });
    expect(saved(ipc, 'purchases').map((p) => p.id)).toEqual(['c1']);
    expect(ipc.changeSets[0]).toMatchObject({ reason: 'compra-borrada', ref: { id: 'c2' } });
  });

  it('una compra marcada «no actualizar precio» no toca los precios escritos a mano', async () => {
    const { ipc, ops } = await setup({ materials: [{ ...resin, lowPrice: 0.5, highPrice: 0.5 }] });
    await ops.savePurchase(purchase({ id: '', materialIds: ['resina'], quantity: 100, totalPrice: 1, updateMaterialsPrice: false }));
    expect(saved(ipc, 'materials')[0]).toMatchObject({ quantity: 300, lowPrice: 0.5, highPrice: 0.5 });
  });

  it('modifica el mismo objeto que tiene abierta la pantalla, no una copia', async () => {
    const { ops, materials } = await setup({ materials: [resin] });
    const openInPage = materials.findById('resina');
    await ops.savePurchase(purchase({ id: '', materialIds: ['resina'], quantity: 50, totalPrice: 1 }));
    expect(openInPage.quantity).toBe(250);
  });

  it('si no se puede guardar, no queda nada a medias: ni la compra ni el stock (Fase 2)', async () => {
    const { ipc, ops, materials, purchases, notifications } = await setup({ materials: [resin] });
    const openInPage = materials.findById('resina');
    ipc.failSaves = true;

    const result = await ops.savePurchase(purchase({ id: '', materialIds: ['resina'], quantity: 50, totalPrice: 1 }));

    expect(result).toBeUndefined();
    expect(notifications.error).toHaveBeenCalledWith(expect.objectContaining({ header: 'No se han podido guardar los últimos cambios' }));
    expect(purchases.getAll()).toEqual([]);
    expect(openInPage.quantity).toBe(200);
    expect(saved(ipc, 'materials')[0].quantity).toBe(200);
  });

  it('si las compras no se pudieron leer, no se guarda la compra ni se suma el stock', async () => {
    const { ipc, ops, materials, purchases, notifications } = await setup({ materials: [resin] }, ['purchases']);
    const result = await ops.savePurchase(purchase({ id: '', materialIds: ['resina'], quantity: 50, totalPrice: 1 }));
    expect(result).toBeUndefined();
    expect(ipc.changeSets).toEqual([]);
    expect(notifications.error).toHaveBeenCalledWith(expect.objectContaining({ header: 'No se ha guardado ningún cambio en compras' }));
    expect(purchases.getAll()).toEqual([]);
    expect(materials.findById('resina').quantity).toBe(200);
  });
});

describe('producción', () => {
  const db = () => ({
    materials: [material({ id: 'resina', name: 'Resina', quantity: 100 })],
    tools: [tool({ id: 'molde', uses: 0, amortizationUses: 100 })],
    products: [product({
      id: 'p',
      name: 'Pendientes',
      variants: [variant({ id: 'v', name: 'Gota azul', unitsProduced: 1, materials: [{ materialId: 'resina', scale: 'g', quantity: 30, normalizedQuantity: 30 }], tools: ['molde'] })],
    })],
  });

  it('gasta material, suma usos y unidades producidas, y lo guarda todo junto', async () => {
    const { ipc, ops } = await setup(db());
    const plan = await ops.registerProduction([{ productId: 'p', variantId: 'v', units: 2 }]);
    expect(plan?.shortfalls).toEqual([]);
    expect(saved(ipc, 'materials')[0].quantity).toBe(40);
    expect(saved(ipc, 'tools')[0].uses).toBe(2);
    expect(saved(ipc, 'products')[0].variants[0].unitsProduced).toBe(3);
    expect(ipc.changeSets).toHaveLength(1);
    expect(ipc.changeSets[0]).toMatchObject({ reason: 'produccion', ref: { collection: 'products', id: 'p', label: 'Pendientes · Gota azul ×2' } });
  });

  it('planificar no cambia nada (sirve para avisar antes)', async () => {
    const { ipc, ops } = await setup(db());
    const plan = ops.planProduction([{ productId: 'p', variantId: 'v', units: 4 }]);
    expect(plan.shortfalls).toEqual([{ materialId: 'resina', name: 'Resina', available: 100, requested: 120 }]);
    expect(ipc.changeSets).toEqual([]);
  });
});

describe('ventas y encargos: unidades vendidas siempre cuadradas', () => {
  const db = () => ({
    products: [product({ id: 'p', variants: [variant({ id: 'a' }), variant({ id: 'b' })] })],
  });
  const line = (variantId: string, units: number) => ({ product: 'p', productVariant: variantId, units, price: 10, unitPrice: 10, profit: 0 });

  it('una venta con varios productos suma en cada variante (L3, L4)', async () => {
    const { ipc, ops } = await setup(db());
    await ops.saveSale(sale({ id: '', products: [line('a', 2), line('b', 1)] }), true);
    expect(saved(ipc, 'products')[0].variants.map((v: any) => v.unitsSold)).toEqual([2, 1]);
    expect(ipc.changeSets).toHaveLength(1);
  });

  it('editar y borrar una venta corrigen las unidades (L4, L5)', async () => {
    const { ipc, ops, sales } = await setup(db());
    const created = (await ops.saveSale(sale({ id: '', products: [line('a', 2)] }), true))!;
    await ops.saveSale({ ...created, products: [line('a', 5)] }, false);
    expect(saved(ipc, 'products')[0].variants[0].unitsSold).toBe(5);
    await ops.deleteSale(created.id);
    expect(sales.getAll()).toEqual([]);
    expect(saved(ipc, 'sales')).toEqual([]);
    expect(saved(ipc, 'products')[0].variants[0].unitsSold).toBe(0);
  });

  it('un encargo marcado como pagado desde el formulario cuenta como vendido (L11)', async () => {
    const { ipc, ops } = await setup(db());
    await ops.saveOrder(order({ id: '', paid: true, paidment: 30, estimatedCostPrice: 10, products: [{ productId: 'p', productVariantId: 'b', quantity: 3 }] }), true);
    expect(saved(ipc, 'products')[0].variants[1].unitsSold).toBe(3);
    expect(saved(ipc, 'orders')[0].profit).toBe(20);
  });

  it('entregar un encargo lo cobra y puede descontar los materiales, solo una vez (L11)', async () => {
    const { ipc, ops } = await setup({
      materials: [material({ id: 'resina', quantity: 100 })],
      products: [product({ id: 'p', variants: [variant({ id: 'a', materials: [{ materialId: 'resina', scale: 'g', quantity: 10, normalizedQuantity: 10 }] })] })],
      orders: [order({ id: 'o', name: 'E-00000001', estimatedCostPrice: 5, products: [{ productId: 'p', productVariantId: 'a', quantity: 2 }] })],
    });
    const delivery = { paidment: 25, deliveryDate: new Date(2026, 11, 18), registerProduction: true };
    await ops.deliverOrder('o', delivery);
    await ops.deliverOrder('o', delivery);
    expect(saved(ipc, 'materials')[0].quantity).toBe(80);
    expect(saved(ipc, 'orders')[0]).toMatchObject({ paid: true, paidment: 25, profit: 20, productionRegistered: true });
    expect(saved(ipc, 'products')[0].variants[0]).toMatchObject({ unitsSold: 2, unitsProduced: 2 });
    // La producción del encargo va en la misma transacción y el stock se apunta como «encargo».
    expect(ipc.changeSets[0]).toMatchObject({ reason: 'encargo', ref: { collection: 'orders', id: 'o', label: 'E-00000001' } });
    expect(Object.keys(ipc.changeSets[0].collections).sort()).toEqual(['materials', 'orders', 'products']);
  });

  it('al arrancar corrige las unidades vendidas de los datos antiguos', async () => {
    const { ipc, ops } = await setup({
      products: [product({ id: 'p', variants: [variant({ id: 'a', unitsSold: 7 })] })],
      sales: [sale({ id: 's', products: [line('a', 2)] })],
    });
    await ops.start();
    expect(saved(ipc, 'products')[0].variants[0].unitsSold).toBe(2);
  });

  it('si las ventas no se pudieron leer, no toca las unidades vendidas', async () => {
    const { ipc, ops } = await setup({
      products: [product({ id: 'p', variants: [variant({ id: 'a', unitsSold: 7 })] })],
    }, ['sales']);
    expect(await ops.syncUnitsSold()).toBe(0);
    expect(ipc.changeSets).toEqual([]);
  });
});

describe('guardados seguidos', () => {
  it('se guardan en el orden en que se hacen', async () => {
    const { ipc, ops } = await setup({ materials: [material({ id: 'resina', quantity: 0 })] });
    const first = ops.savePurchase(purchase({ id: '', materialIds: ['resina'], quantity: 10, totalPrice: 1 }));
    const second = ops.savePurchase(purchase({ id: '', materialIds: ['resina'], quantity: 5, totalPrice: 1 }));
    await Promise.all([first, second]);
    expect(ipc.changeSets.map((c) => c.collections.materials.upsert[0].quantity)).toEqual([10, 15]);
    expect(saved(ipc, 'materials')[0].quantity).toBe(15);
  });

  it('si falla uno, los que dependían de él tampoco se guardan y todo vuelve a como estaba guardado', async () => {
    const { ipc, ops, materials } = await setup({ materials: [material({ id: 'resina', quantity: 0 })] });
    ipc.failSaves = true;
    const first = ops.savePurchase(purchase({ id: '', materialIds: ['resina'], quantity: 10, totalPrice: 1 }));
    const second = ops.savePurchase(purchase({ id: '', materialIds: ['resina'], quantity: 5, totalPrice: 1 }));
    expect(await first).toBeUndefined();
    ipc.failSaves = false;
    // La segunda se calculó con los 10 g de la primera, que no se guardaron: no se guarda.
    expect(await second).toBeUndefined();
    expect(saved(ipc, 'materials')[0].quantity).toBe(0);
    expect(materials.findById('resina').quantity).toBe(0);
  });
});

describe('dónde se usa un material o una herramienta', () => {
  it('lista los productos que lo llevan', async () => {
    const { ops } = await setup({
      products: [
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
    const { ipc, products, settings } = await setup({
      materials: [material({ id: 'resina', highPrice: 0.1 })],
      settings: [{ id: 'ajustes', pricing: { contingencyPercent: 20, markup: 2 } }],
    });
    const v = variant({ id: 'v', materials: [{ materialId: 'resina', scale: 'g', quantity: 100, normalizedQuantity: 100 }] });
    expect(products.variantPricing(v)).toMatchObject({ cost: 10, estimatedCost: 12, suggestedPrice: 24 });
    expect(await settings.savePricing({ contingencyPercent: 10, markup: 3 })).toBe(true);
    expect(products.calculateVariantPrice(v)).toBe(33);
    expect(saved(ipc, 'settings')).toEqual([{ id: 'ajustes', pricing: { contingencyPercent: 10, markup: 3 } }]);
  });
});
