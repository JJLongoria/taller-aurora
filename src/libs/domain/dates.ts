const MS_PER_DAY = 86_400_000;

export type DateLike = Date | string | number;

/**
 * Día del calendario de una fecha, como número de días desde el 1-1-1970.
 *
 * Las fechas que se eligen en un formulario («2026-12-18») se guardan a medianoche UTC: esas se leen
 * como el día que se eligió, sin mirar la zona horaria. El resto (p. ej. `new Date()`) se leen en hora local.
 * Así «hoy» y «el día de entrega» se comparan como días, no como instantes (L14).
 */
export function calendarDay(value: DateLike | null | undefined): number | undefined {
  if (value === null || value === undefined || value === '') {
    return undefined;
  }
  const date = value instanceof Date ? value : new Date(value);
  const time = date.getTime();
  if (Number.isNaN(time)) {
    return undefined;
  }
  if (time % MS_PER_DAY === 0) {
    return time / MS_PER_DAY;
  }
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / MS_PER_DAY;
}

/** Días de calendario que van de `from` a `to` (negativo si `to` ya pasó). */
export function daysBetween(from: DateLike, to: DateLike | null | undefined): number | undefined {
  const start = calendarDay(from);
  const end = calendarDay(to);
  if (start === undefined || end === undefined) {
    return undefined;
  }
  return end - start;
}

/** Las dos fechas caen en el mismo mes (del mismo año), como días del calendario. */
export function sameMonth(a: DateLike | null | undefined, b: DateLike | null | undefined): boolean {
  const first = toDateInputValue(a);
  return first !== '' && first.slice(0, 7) === toDateInputValue(b).slice(0, 7);
}

/** Día de una fecha como lo usan los campos de fecha («2026-12-18»). Vacío si no hay fecha. */
export function toDateInputValue(value: DateLike | null | undefined): string {
  const day = calendarDay(value);
  return day === undefined ? '' : new Date(day * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Fecha elegida en un campo de fecha, guardada a medianoche UTC (así se lee siempre como ese día). */
export function fromDateInputValue(value: DateLike | null | undefined): Date | undefined {
  const text = toDateInputValue(value);
  return text ? new Date(`${text}T00:00:00.000Z`) : undefined;
}

/** «18/12/2026»: el día de una fecha (como `calendarDay`). Vacío si no hay fecha. */
export function formatDay(value: DateLike | null | undefined, options: Intl.DateTimeFormatOptions = {}): string {
  const day = calendarDay(value);
  return day === undefined ? '' : new Date(day * MS_PER_DAY).toLocaleDateString('es-ES', { ...options, timeZone: 'UTC' });
}
