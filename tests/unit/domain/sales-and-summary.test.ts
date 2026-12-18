import { describe, expect, it } from 'vitest';
import {
  buildSummary, orderLines, orderProfit, saleLineProfit, saleTotals, saleUnitPrice, unitsSoldByVariant, unitsSoldUpdates,
} from 'src/libs/domain';
import { material, order, product, purchase, sale, tool, variant } from './factories';

const line = (variantId: string, units: number, price = 10) => ({
  product: 'p', productVariant: variantId, units, price, unitPrice: price / units, profit: 0,
});

describe('unidades vendidas', () => {
  it('cuenta todas las líneas de cada venta, no solo la primera (L4)', () => {
    const sold = unitsSoldByVariant([sale({ id: 's', products: [line('a', 2), line('b', 1), line('a', 1)] })], []);
    expect(Object.fromEntries(sold)).toEqual({ a: 3, b: 1 });
  });

  it('cuenta los encargos pagados, también los marcados desde el formulario (L11)', () => {
    const orders = [
      order({ id: 'pagado', paid: true, products: [{ productId: 'p', productVariantId: 'a', quantity: 4 }] }),
      order({ id: 'pendiente', paid: false, products: [{ productId: 'p', productVariantId: 'a', quantity: 9 }] }),
    ];
    expect(unitsSoldByVariant([], orders).get('a')).toBe(4);
  });

  it('acepta los identificadores guardados como lista de un elemento', () => {
    const legacy = sale({ id: 's', products: [{ ...line('x', 1), productVariant: ['a'] as never }] });
    expect(unitsSoldByVariant([legacy], []).get('a')).toBe(1);
  });

  it('solo propone cambios en las variantes descuadradas', () => {
    const products = [product({
      id: 'p',
      variants: [
        variant({ id: 'a', unitsSold: 3 }),
        variant({ id: 'b', unitsSold: 5 }), // tenía 5, pero se borró una venta (L5)
        variant({ id: 'c' }), // sin ventas y sin dato: no hace falta escribir 0
      ],
    })];
    const sales = [sale({ id: 's', products: [line('a', 3), line('b', 2)] })];
    expect(unitsSoldUpdates(products, sales, [])).toEqual([{ productId: 'p', variantId: 'b', unitsSold: 2 }]);
  });
});

describe('importes de una venta', () => {
  it('beneficio y precio por pieza', () => {
    expect(saleLineProfit(20, 2, 6.435)).toBe(7.13);
    expect(saleUnitPrice(20, 3)).toBe(6.67);
    expect(saleUnitPrice(20, 0)).toBe(0);
  });

  it('totales de varias líneas', () => {
    expect(saleTotals([{ units: 2, price: 0.1, profit: 0.05 }, { units: 1, price: 0.2, profit: null }])).toEqual({
      units: 3, price: 0.3, profit: 0.05,
    });
  });

  it('beneficio de un encargo y sus piezas', () => {
    expect(orderProfit({ paidment: 50, estimatedCostPrice: 12.345 })).toBe(37.66);
    expect(orderLines({
      products: [
        { productId: 'p', productVariantId: 'a', quantity: 2 },
        { productId: '', productVariantId: 'b', quantity: 1 },
        { productId: 'p', productVariantId: 'c', quantity: 0 },
      ],
    })).toEqual([{ productId: 'p', variantId: 'a', units: 2 }]);
  });
});

describe('resumen de inicio', () => {
  const today = new Date(2026, 11, 18, 19, 30);
  const due = (day: number) => `2026-12-${String(day).padStart(2, '0')}T00:00:00.000Z`;
  const base = { purchases: [], tools: [], sales: [], orders: [], materials: [], products: [], today };

  it('suma los ingresos de todas las ventas (L6) y de los encargos cobrados', () => {
    const summary = buildSummary({
      ...base,
      purchases: [purchase({ totalPrice: 0.1 }), purchase({ totalPrice: 0.2 })],
      tools: [tool({ id: 't', price: 30 })],
      sales: [sale({ id: 's1', price: 15 }), sale({ id: 's2', price: 10 })],
      orders: [order({ id: 'o1', paid: true, paidment: 40 }), order({ id: 'o2', paid: false, paidment: 99 })],
    });
    expect(summary).toMatchObject({
      materialExpenses: 0.3,
      toolExpenses: 30,
      totalExpenses: 30.3,
      salesIncome: 25,
      ordersIncome: 40,
      totalIncome: 65,
      profit: 34.7,
    });
  });

  it('un encargo que se entrega hoy es «próximo», no «con retraso» (L14)', () => {
    const summary = buildSummary({ ...base, orders: [order({ id: 'hoy', estimatedDeliveryDate: due(18) as never })] });
    expect(summary.upcomingOrders.map((o) => [o.order.id, o.days])).toEqual([['hoy', 0]]);
    expect(summary.overdueOrders).toEqual([]);
  });

  it('próximos ordenados por fecha (L13), solo los 7 días siguientes y solo pendientes', () => {
    const orders = [
      order({ id: 'dia-25', estimatedDeliveryDate: due(25) as never }),
      order({ id: 'dia-26', estimatedDeliveryDate: due(26) as never }),
      order({ id: 'dia-20', estimatedDeliveryDate: due(20) as never }),
      order({ id: 'entregado', estimatedDeliveryDate: due(19) as never, deliveryDate: new Date(2026, 11, 17) }),
      order({ id: 'cobrado', estimatedDeliveryDate: due(19) as never, paid: true }),
    ];
    expect(buildSummary({ ...base, orders }).upcomingOrders.map((o) => o.order.id)).toEqual(['dia-20', 'dia-25']);
  });

  it('con retraso: los más atrasados primero, como mucho 5', () => {
    const orders = [10, 3, 17, 5, 1, 12].map((day) => order({ id: `dia-${day}`, estimatedDeliveryDate: due(day) as never }));
    expect(buildSummary({ ...base, orders }).overdueOrders.map((o) => o.order.id)).toEqual(['dia-1', 'dia-3', 'dia-5', 'dia-10', 'dia-12']);
  });

  it('materiales a comprar según el stock mínimo, sin los obsoletos', () => {
    const materials = [
      material({ id: 'b', name: 'Mica', quantity: 50, minThreshold: 100 }),
      material({ id: 'a', name: 'Anillas', quantity: 0 }),
      material({ id: 'c', name: 'Resina', quantity: 500, minThreshold: 100 }),
      material({ id: 'd', name: 'Vieja', quantity: 0, obsolete: true }),
    ];
    expect(buildSummary({ ...base, materials }).materialsToBuy.map((m) => m.name)).toEqual(['Anillas', 'Mica']);
  });

  it('los más vendidos salen de las ventas, ordenados, y solo si se vendió alguno (U10)', () => {
    const products = [
      product({ id: 'collar', name: 'Collar', variants: [variant({ id: 'c1' })] }),
      product({ id: 'pendientes', name: 'Pendientes', variants: [variant({ id: 'p1' }), variant({ id: 'p2' })] }),
      product({ id: 'llavero', name: 'Llavero', variants: [variant({ id: 'l1', unitsSold: 99 })] }),
    ];
    const sales = [sale({ id: 's', products: [line('c1', 2), line('p1', 1), line('p2', 3)] })];
    expect(buildSummary({ ...base, products, sales }).topProducts.map((t) => [t.product.name, t.unitsSold])).toEqual([
      ['Pendientes', 4],
      ['Collar', 2],
    ]);
  });
});
