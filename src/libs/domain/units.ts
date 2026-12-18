import { firstValue, roundQuantity, roundTo, toNumber } from './numbers';

/** Unidad en la que se guarda el stock y el precio de un material. */
export type MaterialUnit = 'g' | 'l' | 'u' | 'm' | 'm2';

/**
 * Cómo se compró un material. Los modos «/u» son paquetes de varias unidades iguales de distintos materiales
 * (p. ej. 3 pigmentos de 10 g cada uno): cada material recibe la cantidad indicada.
 */
export type PurchaseMode = 'g' | 'g/u' | 'l' | 'l/u' | 'u' | 'm' | 'm/u' | 'm2' | 'm2/u';

export interface Scale {
  label: string;
  /** Cuántas unidades base hay en una unidad de esta escala (kg → 1000 g). */
  multiplier: number;
}

export const MATERIAL_UNITS: readonly MaterialUnit[] = ['g', 'l', 'u', 'm', 'm2'];

/** Escalas de cada unidad base. Las unidades sueltas («u») no tienen escalas. */
export const SCALES: Readonly<Record<string, Readonly<Record<string, Scale>>>> = {
  g: {
    mg: { label: 'Miligramos', multiplier: 0.001 },
    cg: { label: 'Centigramos', multiplier: 0.01 },
    dg: { label: 'Decigramos', multiplier: 0.1 },
    g: { label: 'Gramos', multiplier: 1 },
    dag: { label: 'Decagramos', multiplier: 10 },
    hg: { label: 'Hectogramos', multiplier: 100 },
    kg: { label: 'Kilogramos', multiplier: 1000 },
  },
  l: {
    ml: { label: 'Mililitros', multiplier: 0.001 },
    cl: { label: 'Centilitros', multiplier: 0.01 },
    dl: { label: 'Decilitros', multiplier: 0.1 },
    l: { label: 'Litros', multiplier: 1 },
  },
  m: {
    mm: { label: 'Milímetros', multiplier: 0.001 },
    cm: { label: 'Centímetros', multiplier: 0.01 },
    dm: { label: 'Decímetros', multiplier: 0.1 },
    m: { label: 'Metros', multiplier: 1 },
    dam: { label: 'Decámetros', multiplier: 10 },
    hm: { label: 'Hectómetros', multiplier: 100 },
    km: { label: 'Kilómetros', multiplier: 1000 },
  },
  m2: {
    mm2: { label: 'Milímetros cuadrados', multiplier: 0.000001 },
    cm2: { label: 'Centímetros cuadrados', multiplier: 0.0001 },
    dm2: { label: 'Decímetros cuadrados', multiplier: 0.01 },
    m2: { label: 'Metros cuadrados', multiplier: 1 },
  },
};

/**
 * Escalas que se ofrecen al apuntar una compra (U24): las de siempre. Las demás (decagramos,
 * hectómetros...) siguen valiendo en las compras antiguas, pero no se proponen.
 */
export const COMMON_SCALES: Readonly<Record<MaterialUnit, readonly string[]>> = {
  g: ['g', 'kg'],
  l: ['ml', 'l'],
  u: [],
  m: ['cm', 'm'],
  m2: ['cm2', 'm2'],
};

/**
 * Modo de compra según la unidad del material y cuántos materiales lleva: con uno, la unidad
 * («g»); con varios, un pack con la misma cantidad de cada uno («g/u»). Las cosas que se cuentan
 * («u») no pueden ir en pack: `undefined`.
 */
export function purchaseModeFor(unit: MaterialUnit | null | undefined, materials: number): PurchaseMode | undefined {
  if (!unit || !isMaterialUnit(unit)) {
    return undefined;
  }
  if (materials <= 1) {
    return unit;
  }
  return unit === 'u' ? undefined : `${unit}/u` as PurchaseMode;
}

/** Claves antiguas escritas al revés (L2): se guardaron compras con ellas. */
const LEGACY_PURCHASE_MODES: Readonly<Record<string, PurchaseMode>> = {
  'u/m': 'm/u',
  'u/m2': 'm2/u',
};

function isMaterialUnit(value: string): value is MaterialUnit {
  return (MATERIAL_UNITS as readonly string[]).includes(value);
}

/** Devuelve el modo de compra válido (corrigiendo las claves antiguas) o `undefined`. */
export function normalizePurchaseMode(mode: string | string[] | null | undefined): PurchaseMode | undefined {
  const raw = firstValue(mode);
  if (!raw) {
    return undefined;
  }
  const value = LEGACY_PURCHASE_MODES[raw] ?? raw;
  const perUnit = value.endsWith('/u');
  const unit = perUnit ? value.slice(0, -2) : value;
  if (!isMaterialUnit(unit) || (perUnit && unit === 'u')) {
    return undefined;
  }
  return value as PurchaseMode;
}

/** ¿Es una compra de varias unidades («Gramos/Unidad», «Metros/Unidad»...)? */
export function isPerUnitPurchase(mode: string | string[] | null | undefined): boolean {
  return normalizePurchaseMode(mode)?.endsWith('/u') ?? false;
}

/** Unidad de material que corresponde a un modo de compra («g/u» → «g»). */
export function materialUnitOfPurchase(mode: string | string[] | null | undefined): MaterialUnit | undefined {
  const normalized = normalizePurchaseMode(mode);
  if (!normalized) {
    return undefined;
  }
  return (normalized.endsWith('/u') ? normalized.slice(0, -2) : normalized) as MaterialUnit;
}

/** Multiplicador de una escala; 1 si la escala no existe para esa unidad. */
export function scaleMultiplier(unit: string | null | undefined, scale: string | string[] | null | undefined): number {
  const key = firstValue(scale);
  const found = unit && key ? SCALES[unit]?.[key] : undefined;
  return found ? found.multiplier : 1;
}

/** Pasa una cantidad en una escala a la unidad base (2,5 kg → 2500 g). */
export function toBaseQuantity(
  quantity: number | null | undefined,
  unit: string | null | undefined,
  scale: string | string[] | null | undefined,
): number {
  return roundQuantity(toNumber(quantity) * scaleMultiplier(unit, scale));
}

/** Nombre de cada unidad, en minúsculas, para los mensajes. */
export const UNIT_NAMES: Readonly<Record<MaterialUnit, { singular: string; plural: string }>> = {
  g: { singular: 'gramo', plural: 'gramos' },
  l: { singular: 'litro', plural: 'litros' },
  u: { singular: 'unidad', plural: 'unidades' },
  m: { singular: 'metro', plural: 'metros' },
  m2: { singular: 'metro cuadrado', plural: 'metros cuadrados' },
};

/** «2,5 gramos», «1 unidad». */
export function formatQuantity(quantity: number, unit: string | null | undefined): string {
  const names = UNIT_NAMES[unit as MaterialUnit];
  const text = quantity.toLocaleString('es-ES', { maximumFractionDigits: 3 });
  if (!names) {
    return text;
  }
  return `${text} ${quantity === 1 ? names.singular : names.plural}`;
}

/**
 * Precio por unidad del material, en la escala en que se entiende mejor: la resina a «29,90 €/kg»
 * (no a «0,0299 €/g»), un pigmento a «0,299 €/g», unos ganchos a «0,24 €/unidad».
 */
export function formatUnitPrice(price: number, unit: string | null | undefined): string {
  const { factor, symbol } = priceScale(toNumber(price), unit);
  return `${formatPriceNumber(toNumber(price) * factor)}\u00a0€/${symbol}`;
}

/** Precio más bajo y más alto pagados: «26,60 – 29,90 €/kg», o uno solo si son iguales. */
export function formatPriceRange(lowPrice: number, highPrice: number, unit: string | null | undefined): string {
  const low = toNumber(lowPrice);
  const high = toNumber(highPrice);
  if (low <= 0 && high <= 0) {
    return 'Sin precio';
  }
  if (low <= 0 || high <= 0 || roundTo(low, 6) === roundTo(high, 6)) {
    return formatUnitPrice(Math.max(low, high), unit);
  }
  const { factor, symbol } = priceScale(Math.max(low, high), unit);
  return `${formatPriceNumber(low * factor)} – ${formatPriceNumber(high * factor)}\u00a0€/${symbol}`;
}

const PRICE_SYMBOLS: Readonly<Record<MaterialUnit, string>> = { g: 'g', l: 'l', u: 'unidad', m: 'm', m2: 'm²' };

function priceScale(price: number, unit: string | null | undefined): { factor: number; symbol: string } {
  if (unit === 'g' && price > 0 && price < 0.1) {
    return { factor: 1000, symbol: 'kg' };
  }
  return { factor: 1, symbol: PRICE_SYMBOLS[unit as MaterialUnit] ?? 'unidad' };
}

/** Céntimos, y hasta 3 decimales cuando es menos de un euro (0,065 €). */
function formatPriceNumber(value: number): string {
  return roundTo(value, value < 1 ? 3 : 2).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: value < 1 ? 3 : 2 });
}
