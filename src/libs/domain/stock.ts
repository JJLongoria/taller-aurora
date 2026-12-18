import { IMaterial } from 'src/libs/types/material.interface';
import { roundQuantity, toNumber } from './numbers';

/** Cambios de stock por material: positivo entra, negativo sale. En la unidad base del material. */
export type StockChanges = Map<string, number>;

export interface MaterialStockUpdate {
  id: string;
  quantity: number;
}

/** Se pidió sacar más de lo que había: el stock se queda en 0. */
export interface StockShortfall {
  materialId: string;
  name: string;
  available: number;
  requested: number;
}

export interface StockResult {
  updates: MaterialStockUpdate[];
  shortfalls: StockShortfall[];
  /** Materiales que ya no existen (se borraron): no se tocan. */
  missingMaterialIds: string[];
}

/** Suma `amount` al cambio de `id`. */
export function addChange(changes: StockChanges, id: string, amount: number): StockChanges {
  changes.set(id, (changes.get(id) ?? 0) + amount);
  return changes;
}

/** Quita los cambios que se anulan (p. ej. editar una compra sin cambiar la cantidad). */
export function withoutZeroChanges(changes: StockChanges): StockChanges {
  for (const [id, amount] of changes) {
    if (Math.abs(roundQuantity(amount)) === 0) {
      changes.delete(id);
    }
  }
  return changes;
}

/**
 * Calcula el stock que queda tras aplicar los cambios. No modifica los materiales.
 * El stock nunca baja de 0: si falta, se anota en `shortfalls`.
 */
export function applyStockChanges(materials: readonly IMaterial[], changes: StockChanges): StockResult {
  const byId = new Map(materials.map((material) => [material.id, material]));
  const result: StockResult = { updates: [], shortfalls: [], missingMaterialIds: [] };
  for (const [id, change] of changes) {
    const material = byId.get(id);
    if (!material) {
      result.missingMaterialIds.push(id);
      continue;
    }
    const available = roundQuantity(toNumber(material.quantity));
    const next = roundQuantity(available + change);
    if (next < 0) {
      result.shortfalls.push({ materialId: id, name: material.name, available, requested: roundQuantity(-change) });
    }
    result.updates.push({ id, quantity: Math.max(0, next) });
  }
  return result;
}

/**
 * ¿Hay que comprar más? Cuando se acaba o baja hasta el stock mínimo. Los materiales que ya no se usan
 * (obsoletos) no avisan.
 */
export function needsRestock(material: IMaterial): boolean {
  if (material.obsolete) {
    return false;
  }
  const quantity = toNumber(material.quantity);
  const minimum = toNumber(material.minThreshold);
  return quantity <= 0 || (minimum > 0 && quantity <= minimum);
}
