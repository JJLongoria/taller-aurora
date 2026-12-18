import { describe, expect, it } from 'vitest';
import {
  calendarDay, daysBetween, firstValue, formatDay, formatMoneyRange, formatNumber, formatPriceRange, formatQuantity, formatUnitPrice, fromDateInputValue, toDateInputValue, isPerUnitPurchase, materialUnitOfPurchase, normalizePurchaseMode,
  roundMoney, roundQuantity, roundTo, scaleMultiplier, toBaseQuantity, COMMON_SCALES, purchaseModeFor, SCALES,
} from 'src/libs/domain';

describe('redondeo', () => {
  it('no arrastra errores de coma flotante', () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    expect(roundMoney(1.005)).toBe(1.01);
    expect(roundMoney(-1.005)).toBe(-1.01);
    expect(roundTo(2.5, 0)).toBe(3);
    expect(roundTo(1234.5678, 0)).toBe(1235);
  });

  it('las cantidades guardan hasta la millonésima (1 mm² en m²)', () => {
    expect(roundQuantity(0.000001)).toBe(0.000001);
    expect(roundQuantity(0.0000004)).toBe(0);
  });

  it('lo que no es un número cuenta como 0', () => {
    expect(roundMoney(Number.NaN)).toBe(0);
    expect(roundMoney(Infinity)).toBe(0);
    expect(Object.is(roundMoney(-0.0001), 0)).toBe(true);
  });

  it('firstValue acepta valores sueltos y listas de un elemento', () => {
    expect(firstValue('g')).toBe('g');
    expect(firstValue(['g'])).toBe('g');
    expect(firstValue([])).toBeUndefined();
    expect(firstValue(null)).toBeUndefined();
  });
});

describe('modos de compra', () => {
  it('corrige las claves antiguas escritas al revés (L2)', () => {
    expect(normalizePurchaseMode('u/m')).toBe('m/u');
    expect(normalizePurchaseMode('u/m2')).toBe('m2/u');
    expect(isPerUnitPurchase('u/m')).toBe(true);
    expect(materialUnitOfPurchase('u/m2')).toBe('m2');
  });

  it('reconoce los modos por unidad y su unidad de material', () => {
    expect(isPerUnitPurchase('g/u')).toBe(true);
    expect(isPerUnitPurchase(['m/u'])).toBe(true);
    expect(isPerUnitPurchase('g')).toBe(false);
    expect(materialUnitOfPurchase('l/u')).toBe('l');
    expect(materialUnitOfPurchase('u')).toBe('u');
  });

  it('rechaza modos que no existen', () => {
    expect(normalizePurchaseMode('u/u')).toBeUndefined();
    expect(normalizePurchaseMode('kg')).toBeUndefined();
    expect(normalizePurchaseMode('')).toBeUndefined();
    expect(normalizePurchaseMode(undefined)).toBeUndefined();
  });
});

describe('escalas', () => {
  it('pasa cada escala a la unidad base', () => {
    expect(toBaseQuantity(2.5, 'g', 'kg')).toBe(2500);
    expect(toBaseQuantity(250, 'l', 'ml')).toBe(0.25);
    expect(toBaseQuantity(35, 'm', 'cm')).toBe(0.35);
    expect(toBaseQuantity(5, 'm2', 'cm2')).toBe(0.0005);
    expect(toBaseQuantity(3, 'u', undefined)).toBe(3);
  });

  it('una escala desconocida o de otra unidad no multiplica', () => {
    expect(scaleMultiplier('l', 'kg')).toBe(1);
    expect(scaleMultiplier('g', 'nada')).toBe(1);
    expect(scaleMultiplier(undefined, 'kg')).toBe(1);
  });

  it('acepta la escala como lista de un elemento (formularios antiguos)', () => {
    expect(toBaseQuantity(2, 'g', ['kg'])).toBe(2000);
  });
});

describe('fechas como días de calendario (L14)', () => {
  it('una fecha elegida en un formulario (medianoche UTC) es ese día, en cualquier zona horaria', () => {
    expect(calendarDay('2026-12-18T00:00:00.000Z')).toBe(Date.UTC(2026, 11, 18) / 86_400_000);
  });

  it('una hora cualquiera cuenta como el día local', () => {
    expect(calendarDay(new Date(2026, 11, 18, 23, 59))).toBe(Date.UTC(2026, 11, 18) / 86_400_000);
    expect(calendarDay(new Date(2026, 11, 18, 0, 1))).toBe(Date.UTC(2026, 11, 18) / 86_400_000);
  });

  it('cuenta días enteros entre dos fechas', () => {
    const today = new Date(2026, 11, 18, 19, 30);
    expect(daysBetween(today, '2026-12-18T00:00:00.000Z')).toBe(0);
    expect(daysBetween(today, '2026-12-25T00:00:00.000Z')).toBe(7);
    expect(daysBetween(today, '2026-12-17T00:00:00.000Z')).toBe(-1);
    expect(daysBetween(today, undefined)).toBeUndefined();
    expect(daysBetween(today, 'no es una fecha')).toBeUndefined();
  });

  it('los campos de fecha enseñan el día guardado, venga como venga', () => {
    expect(toDateInputValue('2026-11-03T00:00:00.000Z')).toBe('2026-11-03');
    expect(toDateInputValue('2023-08-30')).toBe('2023-08-30');
    expect(toDateInputValue(new Date(2026, 11, 18, 23, 59))).toBe('2026-12-18');
    expect(toDateInputValue(null)).toBe('');
    expect(toDateInputValue('no es una fecha')).toBe('');
  });

  it('las listas enseñan el día guardado', () => {
    expect(formatDay('2026-11-03T00:00:00.000Z')).toBe('3/11/2026');
    expect(formatDay(new Date(2026, 11, 18, 23, 59))).toBe('18/12/2026');
    expect(formatDay(undefined)).toBe('');
  });

  it('el día elegido en un campo se guarda a medianoche UTC', () => {
    expect(fromDateInputValue('2026-12-18')?.toISOString()).toBe('2026-12-18T00:00:00.000Z');
    expect(fromDateInputValue(new Date(2026, 11, 18, 0, 30))?.toISOString()).toBe('2026-12-18T00:00:00.000Z');
    expect(fromDateInputValue('')).toBeUndefined();
  });
});

/** Los importes llevan un espacio duro antes de «€» (para que no se separe); aquí se compara sin él. */
const plain = (text: string) => text.replace(/\u00a0/g, ' ');

describe('números y precios en formato español (U6)', () => {
  it('sin ceros de más', () => {
    expect(formatNumber(1640)).toBe('1640');
    expect(formatNumber(2.5)).toBe('2,5');
    expect(formatNumber(0.07)).toBe('0,07');
    expect(formatNumber(12345.678)).toBe('12.345,68');
    expect(formatQuantity(3.2, 'm')).toBe('3,2 metros');
  });

  it('el precio de cada material en la escala que se entiende', () => {
    expect(plain(formatUnitPrice(0.0299, 'g'))).toBe('29,90 €/kg');
    expect(plain(formatUnitPrice(0.299, 'g'))).toBe('0,299 €/g');
    expect(plain(formatUnitPrice(0.24, 'u'))).toBe('0,24 €/unidad');
    expect(plain(formatUnitPrice(0.065, 'u'))).toBe('0,065 €/unidad');
    expect(plain(formatUnitPrice(115, 'l'))).toBe('115,00 €/l');
    expect(plain(formatUnitPrice(1.8, 'm'))).toBe('1,80 €/m');
    expect(plain(formatUnitPrice(12, 'm2'))).toBe('12,00 €/m²');
  });

  it('el precio más bajo y más alto, juntos', () => {
    expect(plain(formatPriceRange(0.0266, 0.0299, 'g'))).toBe('26,60 – 29,90 €/kg');
    expect(plain(formatPriceRange(0.24, 0.24, 'u'))).toBe('0,24 €/unidad');
    expect(plain(formatPriceRange(0, 0.24, 'u'))).toBe('0,24 €/unidad');
    expect(plain(formatPriceRange(0, 0, 'g'))).toBe('Sin precio');
  });

  it('un rango de importes', () => {
    expect(plain(formatMoneyRange([0.95, 0.92, 0.94]))).toBe('0,92 – 0,95 €');
    expect(plain(formatMoneyRange([3, 3]))).toBe('3,00 €');
    expect(plain(formatMoneyRange([]))).toBe('');
  });
});

describe('compras más sencillas (U24)', () => {
  it('el modo sale del material y de cuántos lleva la compra', () => {
    expect(purchaseModeFor('g', 1)).toBe('g');
    expect(purchaseModeFor('g', 3)).toBe('g/u');
    expect(purchaseModeFor('m2', 2)).toBe('m2/u');
    expect(purchaseModeFor('u', 1)).toBe('u');
    expect(purchaseModeFor('u', 2)).toBeUndefined();
    expect(purchaseModeFor(undefined, 1)).toBeUndefined();
  });

  it('solo se proponen las escalas de siempre, y todas existen', () => {
    for (const [unit, scales] of Object.entries(COMMON_SCALES)) {
      for (const scale of scales) {
        expect(SCALES[unit][scale], `${unit}: ${scale}`).toBeDefined();
      }
    }
    expect(COMMON_SCALES.g).toEqual(['g', 'kg']);
  });
});
