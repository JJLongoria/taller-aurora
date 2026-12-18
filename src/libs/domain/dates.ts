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
