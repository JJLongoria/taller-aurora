import { describe, expect, it } from 'vitest';
import { CoreUtils } from 'src/libs/utils/core.utils';
import { MathUtils } from 'src/libs/utils/math.utils';

describe('MathUtils (L16)', () => {
  it('round(x, 0) redondea a enteros, no a 2 decimales', () => {
    expect(MathUtils.round(2.567, 0)).toBe(3);
    expect(MathUtils.round(2.567)).toBe(2.57);
    expect(MathUtils.round(1.005, 2)).toBe(1.01);
    expect(MathUtils.round(0.0000123, 6)).toBe(0.000012);
  });

  it('average funciona con números y con objetos', () => {
    expect(MathUtils.average([1, 2, 3])).toBe(2);
    expect(MathUtils.average([{ price: 2 }, { price: 4 }, { price: 6 }], 'price')).toBe(4);
    expect(MathUtils.average([])).toBeUndefined();
  });
});

describe('CoreUtils.sort (L13)', () => {
  const orders = [
    { name: 'C', date: '2026-12-20T00:00:00.000Z', units: 10 },
    { name: 'a', date: '2026-12-18T00:00:00.000Z', units: 2 },
    { name: 'B', date: '2026-12-19T00:00:00.000Z', units: 33 },
  ];

  it('devuelve la lista ordenada, sin tocar la original', () => {
    expect(CoreUtils.sort<typeof orders[0]>(orders, ['date']).map((o) => o.name)).toEqual(['a', 'B', 'C']);
    expect(orders.map((o) => o.name)).toEqual(['C', 'a', 'B']);
  });

  it('ordena números como números (10 después de 2)', () => {
    expect(CoreUtils.sort<typeof orders[0]>(orders, ['units']).map((o) => o.units)).toEqual([2, 10, 33]);
    expect(CoreUtils.sortReverse<typeof orders[0]>(orders, ['units']).map((o) => o.units)).toEqual([33, 10, 2]);
  });

  it('textos sin distinguir mayúsculas salvo que se pida', () => {
    expect(CoreUtils.sort<typeof orders[0]>(orders, ['name']).map((o) => o.name)).toEqual(['a', 'B', 'C']);
    expect(CoreUtils.sort<string>(['b', 'A', 'c'])).toEqual(['A', 'b', 'c']);
    expect(CoreUtils.sort<number>([3, 1, 2])).toEqual([1, 2, 3]);
  });
});
