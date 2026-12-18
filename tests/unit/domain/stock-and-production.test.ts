import { describe, expect, it } from 'vitest';
import {
  applyStockChanges, describeProductionProblems, describeStockMovement, formatDaysFromToday, formatMoney, formatQuantity, formatStockDelta,
  needsRestock, planProduction,
} from 'src/libs/domain';
import { material, tool, variant } from './factories';

describe('aplicar cambios de stock', () => {
  const materials = [material({ id: 'resina', name: 'Resina', quantity: 100 })];

  it('suma y resta sin errores de redondeo', () => {
    const result = applyStockChanges([material({ id: 'a', quantity: 0.1 })], new Map([['a', 0.2]]));
    expect(result.updates).toEqual([{ id: 'a', quantity: 0.3 }]);
  });

  it('nunca deja el stock en negativo y avisa de lo que falta', () => {
    const result = applyStockChanges(materials, new Map([['resina', -150]]));
    expect(result.updates).toEqual([{ id: 'resina', quantity: 0 }]);
    expect(result.shortfalls).toEqual([{ materialId: 'resina', name: 'Resina', available: 100, requested: 150 }]);
  });

  it('un material borrado no rompe nada: se anota y se salta', () => {
    const result = applyStockChanges(materials, new Map([['borrado', -5]]));
    expect(result.updates).toEqual([]);
    expect(result.missingMaterialIds).toEqual(['borrado']);
  });

  it('no modifica los materiales que recibe', () => {
    applyStockChanges(materials, new Map([['resina', 10]]));
    expect(materials[0].quantity).toBe(100);
  });
});

describe('materiales a comprar (L8)', () => {
  it('avisa al llegar al stock mínimo, no solo al acabarse', () => {
    expect(needsRestock(material({ id: 'a', quantity: 100, minThreshold: 100 }))).toBe(true);
    expect(needsRestock(material({ id: 'a', quantity: 101, minThreshold: 100 }))).toBe(false);
  });

  it('avisa si se acabó aunque no tenga mínimo', () => {
    expect(needsRestock(material({ id: 'a', quantity: 0 }))).toBe(true);
    expect(needsRestock(material({ id: 'a', quantity: 5 }))).toBe(false);
  });

  it('no avisa de los materiales que ya no se usan', () => {
    expect(needsRestock(material({ id: 'a', quantity: 0, obsolete: true }))).toBe(false);
  });
});

describe('registrar producción', () => {
  const materials = [
    material({ id: 'resina', name: 'Resina', quantity: 1000 }),
    material({ id: 'anilla', name: 'Anilla', priceCalculation: 'u', quantity: 10 }),
  ];
  const tools = [tool({ id: 'molde', uses: 8, amortizationUses: 10 })];
  const earring = variant({
    id: 'pendiente-azul',
    unitsProduced: 2,
    materials: [
      { materialId: 'resina', scale: 'g', quantity: 50, normalizedQuantity: 50 },
      { materialId: 'anilla', scale: 'u', quantity: 2, normalizedQuantity: 2 },
    ],
    tools: ['molde'],
  });

  it('gasta material, suma usos de herramienta y unidades producidas', () => {
    const plan = planProduction([{ productId: 'pendientes', variant: earring, units: 3 }], materials, tools);
    expect(plan.updates).toEqual([{ id: 'resina', quantity: 850 }, { id: 'anilla', quantity: 4 }]);
    expect(plan.toolUpdates).toEqual([{ id: 'molde', uses: 11, amortized: true }]);
    expect(plan.variantUpdates).toEqual([{ productId: 'pendientes', variantId: 'pendiente-azul', unitsProduced: 5 }]);
    expect(plan.shortfalls).toEqual([]);
  });

  it('avisa si no hay material suficiente', () => {
    const plan = planProduction([{ productId: 'pendientes', variant: earring, units: 6 }], materials, tools);
    expect(plan.shortfalls).toEqual([{ materialId: 'anilla', name: 'Anilla', available: 10, requested: 12 }]);
    expect(plan.updates).toContainEqual({ id: 'anilla', quantity: 0 });
  });

  it('con materiales o herramientas borrados no falla: los salta y los nombra (L10)', () => {
    const orphan = variant({
      id: 'huerfana',
      materials: [{ materialId: 'borrado', scale: 'g', quantity: 5, normalizedQuantity: 5 }],
      tools: ['herramienta-borrada'],
    });
    const plan = planProduction([{ productId: 'p', variant: orphan, units: 1 }], materials, tools);
    expect(plan.missingMaterialIds).toEqual(['borrado']);
    expect(plan.missingToolIds).toEqual(['herramienta-borrada']);
    expect(plan.updates).toEqual([]);
    expect(plan.variantUpdates).toEqual([{ productId: 'p', variantId: 'huerfana', unitsProduced: 1 }]);
  });

  it('calcula la cantidad si la variante antigua no la tenía guardada', () => {
    const legacy = variant({ id: 'v', materials: [{ materialId: 'resina', scale: 'kg', quantity: 0.1 }] });
    const plan = planProduction([{ productId: 'p', variant: legacy, units: 1 }], materials, []);
    expect(plan.updates).toEqual([{ id: 'resina', quantity: 900 }]);
  });

  it('junta varias líneas del mismo encargo', () => {
    const plan = planProduction([
      { productId: 'pendientes', variant: earring, units: 1 },
      { productId: 'pendientes', variant: earring, units: 2 },
    ], materials, tools);
    expect(plan.updates).toContainEqual({ id: 'resina', quantity: 850 });
    expect(plan.toolUpdates).toEqual([{ id: 'molde', uses: 11, amortized: true }]);
    expect(plan.variantUpdates).toEqual([{ productId: 'pendientes', variantId: 'pendiente-azul', unitsProduced: 5 }]);
  });

  it('0 unidades no cambia nada', () => {
    const plan = planProduction([{ productId: 'p', variant: earring, units: 0 }], materials, tools);
    expect(plan.updates).toEqual([]);
    expect(plan.toolUpdates).toEqual([]);
    expect(plan.variantUpdates).toEqual([]);
  });

  it('una herramienta sin usos de amortización conserva su marca', () => {
    const plan = planProduction(
      [{ productId: 'p', variant: variant({ id: 'v', tools: ['pincel'] }), units: 1 }],
      [], [tool({ id: 'pincel', amortized: true })],
    );
    expect(plan.toolUpdates).toEqual([{ id: 'pincel', uses: 1, amortized: true }]);
  });
});

describe('avisos antes de registrar producción', () => {
  it('dice cuánto falta de cada material, en su unidad', () => {
    const materials = [material({ id: 'resina', name: 'Resina', quantity: 20.5 })];
    const plan = planProduction(
      [{ productId: 'p', variant: variant({ id: 'v', materials: [{ materialId: 'resina', scale: 'g', quantity: 30, normalizedQuantity: 30 }] }), units: 1 }],
      materials, [],
    );
    expect(describeProductionProblems(plan, materials)).toEqual(['Hacen falta 30 gramos de «Resina» y solo hay 20,5 gramos: se quedará a 0.']);
  });

  it('avisa de materiales y herramientas borrados', () => {
    const plan = planProduction(
      [{ productId: 'p', variant: variant({ id: 'v', materials: [{ materialId: 'x', scale: 'g', quantity: 1 }, { materialId: 'y', scale: 'g', quantity: 1 }], tools: ['t'] }), units: 1 }],
      [], [],
    );
    expect(describeProductionProblems(plan, [])).toEqual([
      'La pieza lleva 2 materiales que ya no existen: no se pueden descontar.',
      'La pieza usa una herramienta que ya no existe: no se cuenta su uso.',
    ]);
  });

  it('sin problemas, sin avisos', () => {
    expect(describeProductionProblems(planProduction([], [], []), [])).toEqual([]);
  });
});

describe('textos de cantidades y dinero', () => {
  it('formatea cantidades con su unidad en singular o plural', () => {
    expect(formatQuantity(1, 'u')).toBe('1 unidad');
    expect(formatQuantity(2.5, 'm2')).toBe('2,5 metros cuadrados');
    expect(formatQuantity(1234.5678, 'g')).toBe('1234,568 gramos');
    expect(formatQuantity(3, 'desconocida')).toBe('3');
  });

  it('formatea euros y días', () => {
    expect(formatMoney(1234.5).replace(/\s/g, ' ')).toBe('1234,50 €');
    expect(formatDaysFromToday(0)).toBe('hoy');
    expect(formatDaysFromToday(1)).toBe('mañana');
    expect(formatDaysFromToday(-1)).toBe('ayer');
    expect(formatDaysFromToday(4)).toBe('en 4 días');
    expect(formatDaysFromToday(-3)).toBe('hace 3 días');
  });
});

describe('movimientos del almacén', () => {
  it('describe cada motivo en palabras del taller', () => {
    expect(describeStockMovement({ reason: 'compra', refLabel: 'C-00000003' })).toBe('Compra C-00000003');
    expect(describeStockMovement({ reason: 'compra-borrada', refLabel: 'C-00000003' })).toBe('Compra C-00000003 borrada');
    expect(describeStockMovement({ reason: 'produccion', refLabel: 'Pendientes · Gota azul ×2' })).toBe('Piezas hechas: Pendientes · Gota azul ×2');
    expect(describeStockMovement({ reason: 'encargo', refLabel: 'E-00000001' })).toBe('Encargo E-00000001 entregado');
    expect(describeStockMovement({ reason: 'ajuste', refLabel: null })).toBe('Cambiado a mano');
    expect(describeStockMovement({ reason: 'desconocido', refLabel: null })).toBe('Otro cambio');
  });

  it('enseña el cambio con su signo y su unidad', () => {
    expect(formatStockDelta(500, 'g')).toBe('+500 gramos');
    expect(formatStockDelta(-2, 'u')).toBe('−2 unidades');
    expect(formatStockDelta(-1.5, 'm2')).toBe('−1,5 metros cuadrados');
  });
});
