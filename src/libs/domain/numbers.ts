/**
 * Redondeo sin los errores típicos de coma flotante (1,005 → 1,01; 0,1 + 0,2 → 0,3).
 * Redondea «hacia fuera» en los empates, igual para positivos y negativos.
 */
export function roundTo(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const factor = 10 ** decimals;
  // toPrecision(15) limpia el ruido binario (100,49999999999999 → 100,5) antes de redondear.
  const scaled = Number((Math.abs(value) * factor).toPrecision(15));
  return (Math.sign(value) * Math.round(scaled)) / factor || 0;
}

/** Dinero: céntimos. */
export function roundMoney(value: number): number {
  return roundTo(value, 2);
}

/**
 * Cantidades de material en su unidad base (g, l, u, m, m²).
 * Seis decimales: 1 mm² = 0,000001 m² no se pierde al redondear.
 */
export function roundQuantity(value: number): number {
  return roundTo(value, 6);
}

/** Convierte cualquier cosa a número; lo que no es un número finito cuenta como 0. */
export function toNumber(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

/** Los formularios antiguos guardan a veces los valores de un desplegable como lista de un elemento. */
export function firstValue<T>(value: T | T[] | null | undefined): T | undefined {
  if (Array.isArray(value)) {
    return value[0] ?? undefined;
  }
  return value ?? undefined;
}

/** Número en formato español, sin ceros de más: «2,5», «1640», «0,07». */
export function formatNumber(value: number, maxDecimals = 2): string {
  return roundTo(toNumber(value), maxDecimals).toLocaleString('es-ES', { maximumFractionDigits: maxDecimals });
}

/** «1.234,50 €». */
export function formatMoney(value: number): string {
  return toNumber(value).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
}

/** «0,92 – 0,95 €», o un solo importe si son iguales. Vacío si no hay ninguno. */
export function formatMoneyRange(values: readonly number[]): string {
  if (values.length === 0) {
    return '';
  }
  const min = roundMoney(Math.min(...values.map(toNumber)));
  const max = roundMoney(Math.max(...values.map(toNumber)));
  if (min === max) {
    return formatMoney(min);
  }
  return `${min.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} – ${formatMoney(max)}`;
}

/** «hoy», «mañana», «en 3 días», «ayer», «hace 2 días». */
export function formatDaysFromToday(days: number): string {
  if (days === 0) return 'hoy';
  if (days === 1) return 'mañana';
  if (days === -1) return 'ayer';
  return days > 0 ? `en ${days} días` : `hace ${-days} días`;
}
