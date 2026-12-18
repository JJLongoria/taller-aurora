import { describe, expect, it } from 'vitest';
import {
  materialPriceRange, purchaseQuantityPerMaterial, purchaseStockChanges, purchaseStockDelta, purchaseUnitPrice,
  validatePurchase,
} from 'src/libs/domain';
import { material, purchase } from './factories';

const asObject = (changes: Map<string, number>) => Object.fromEntries(changes);

describe('precio por unidad de una compra', () => {
  it('1 kg de resina por 25 € sale a 0,025 €/g', () => {
    const resin = purchase({ materialIds: ['resina'], quantity: 1, scale: 'kg', totalPrice: 25 });
    expect(purchaseQuantityPerMaterial(resin)).toBe(1000);
    expect(purchaseUnitPrice(resin)).toBe(0.025);
  });

  it('3 pigmentos de 10 g por 6 € salen a 0,2 €/g', () => {
    const pigments = purchase({
      materialIds: ['rojo', 'azul', 'verde'], priceCalculation: 'g/u', quantity: 10, scale: 'g', units: 3, totalPrice: 6,
    });
    expect(purchaseUnitPrice(pigments)).toBe(0.2);
  });

  it('las compras «Metros/Unidad» guardadas con la clave antigua también se calculan (L2)', () => {
    const ribbons = purchase({
      materialIds: ['cinta-roja', 'cinta-azul'], priceCalculation: 'u/m' as never, quantity: 50, scale: 'cm', units: 0, totalPrice: 2,
    });
    // Sin unidades guardadas, cuenta un paquete por material: 2 × 0,5 m.
    expect(purchaseQuantityPerMaterial(ribbons)).toBe(0.5);
    expect(purchaseUnitPrice(ribbons)).toBe(2);
  });

  it('sin cantidad o sin precio, el precio es 0 (no infinito)', () => {
    expect(purchaseUnitPrice(purchase({ quantity: 0, totalPrice: 10 }))).toBe(0);
    expect(purchaseUnitPrice(purchase({ quantity: 10, totalPrice: 0 }))).toBe(0);
  });
});

describe('stock que suma una compra', () => {
  it('suma la cantidad a cada material (L1)', () => {
    const pigments = purchase({ materialIds: ['rojo', 'azul'], priceCalculation: 'g/u', quantity: 10, units: 2, totalPrice: 4 });
    expect(asObject(purchaseStockChanges(pigments))).toEqual({ rojo: 10, azul: 10 });
  });

  it('no suma nada si se marcó «no actualizar cantidad»', () => {
    expect(purchaseStockChanges(purchase({ materialIds: ['resina'], quantity: 1, updateMaterialsQuantity: false })).size).toBe(0);
  });

  it('las compras antiguas sin la marca no sumaron stock, así que tampoco lo restan al borrarlas', () => {
    const legacy = purchase({ materialIds: ['resina'], quantity: 1, scale: 'kg' });
    delete (legacy as Partial<typeof legacy>).updateMaterialsQuantity;
    expect(purchaseStockDelta(legacy, undefined).size).toBe(0);
  });
});

describe('editar y borrar una compra deshacen lo anterior (L5)', () => {
  const before = purchase({ materialIds: ['resina'], quantity: 1, scale: 'kg', totalPrice: 25 });

  it('crear suma', () => {
    expect(asObject(purchaseStockDelta(undefined, before))).toEqual({ resina: 1000 });
  });

  it('borrar resta lo que sumó', () => {
    expect(asObject(purchaseStockDelta(before, undefined))).toEqual({ resina: -1000 });
  });

  it('editar solo aplica la diferencia', () => {
    expect(asObject(purchaseStockDelta(before, { ...before, quantity: 1.5 }))).toEqual({ resina: 500 });
  });

  it('editar sin cambiar la cantidad no toca el stock', () => {
    expect(purchaseStockDelta(before, { ...before, totalPrice: 30 }).size).toBe(0);
  });

  it('cambiar el material pasa la cantidad de uno a otro', () => {
    expect(asObject(purchaseStockDelta(before, { ...before, materialIds: ['epoxi'] }))).toEqual({ resina: -1000, epoxi: 1000 });
  });

  it('desmarcar «actualizar cantidad» al editar quita lo que se sumó', () => {
    expect(asObject(purchaseStockDelta(before, { ...before, updateMaterialsQuantity: false }))).toEqual({ resina: -1000 });
  });
});

describe('precio mínimo y máximo de un material (L9)', () => {
  const cheap = purchase({ id: 'a', materialIds: ['resina'], quantity: 1, scale: 'kg', totalPrice: 20 });
  const expensive = purchase({ id: 'b', materialIds: ['resina'], quantity: 1, scale: 'kg', totalPrice: 25 });

  it('salen de las compras: el mínimo ya no se queda en 0', () => {
    expect(materialPriceRange('resina', [cheap])).toEqual({ lowPrice: 0.02, highPrice: 0.02 });
    expect(materialPriceRange('resina', [cheap, expensive])).toEqual({ lowPrice: 0.02, highPrice: 0.025 });
  });

  it('al borrar la compra más cara, el máximo baja', () => {
    expect(materialPriceRange('resina', [cheap])?.highPrice).toBe(0.02);
  });

  it('ignora las compras marcadas «no actualizar precio» y las de otros materiales', () => {
    const ignored = { ...expensive, updateMaterialsPrice: false };
    const other = purchase({ materialIds: ['mica'], quantity: 10, totalPrice: 50 });
    expect(materialPriceRange('resina', [cheap, ignored, other])).toEqual({ lowPrice: 0.02, highPrice: 0.02 });
  });

  it('sin compras no hay rango: se conservan los precios escritos a mano', () => {
    expect(materialPriceRange('resina', [])).toBeUndefined();
  });
});

describe('validar una compra', () => {
  const materials = [
    material({ id: 'resina', priceCalculation: 'g' }),
    material({ id: 'rojo', priceCalculation: 'g' }),
    material({ id: 'cinta', priceCalculation: 'm' }),
  ];

  it('una compra correcta no tiene problemas', () => {
    expect(validatePurchase(purchase({ materialIds: ['resina'] }), materials)).toEqual([]);
  });

  it('sin materiales', () => {
    expect(validatePurchase(purchase({ materialIds: [] }), materials)).toEqual([{ code: 'no-materials' }]);
  });

  it('por unidad: tantas unidades como materiales', () => {
    const problems = validatePurchase(purchase({ materialIds: ['resina', 'rojo'], priceCalculation: 'g/u', units: 3 }), materials);
    expect(problems).toContainEqual({ code: 'units-mismatch', units: 3, materials: 2 });
  });

  it('material repetido, inexistente o de otra unidad', () => {
    const problems = validatePurchase(purchase({ materialIds: ['resina', 'resina', 'borrado', 'cinta'] }), materials);
    expect(problems).toContainEqual({ code: 'duplicate-material', materialIds: ['resina'] });
    expect(problems).toContainEqual({ code: 'unknown-material', materialIds: ['borrado'] });
    expect(problems).toContainEqual({ code: 'unit-mismatch', materialIds: ['cinta'], expected: 'g' });
  });

  it('acepta materiales en metros para una compra «Metros/Unidad» con la clave antigua (L2)', () => {
    expect(validatePurchase(purchase({ materialIds: ['cinta'], priceCalculation: 'u/m' as never, units: 1 }), materials)).toEqual([]);
  });
});
