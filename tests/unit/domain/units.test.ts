import { describe, expect, it } from 'vitest';
import {
  calendarDay, daysBetween, firstValue, isPerUnitPurchase, materialUnitOfPurchase, normalizePurchaseMode,
  roundMoney, roundQuantity, roundTo, scaleMultiplier, toBaseQuantity,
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
});
