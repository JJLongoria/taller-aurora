import { IMaterial } from 'src/libs/types/material.interface';
import { IPurchase } from 'src/libs/types/purchase.interface';
import { roundTo, toNumber } from './numbers';
import { addChange, StockChanges, withoutZeroChanges } from './stock';
import { isPerUnitPurchase, MaterialUnit, materialUnitOfPurchase, toBaseQuantity } from './units';

/** Lo que hace falta de una compra para calcular stock y precios. Las compras antiguas pueden venir incompletas. */
export type PurchaseData = Partial<Pick<IPurchase,
  'materialIds' | 'quantity' | 'scale' | 'units' | 'totalPrice' | 'priceCalculation' | 'updateMaterialsPrice' | 'updateMaterialsQuantity'
>>;

/** Cantidad que recibe cada material de la compra, en su unidad base. */
export function purchaseQuantityPerMaterial(purchase: PurchaseData): number {
  return toBaseQuantity(purchase.quantity, materialUnitOfPurchase(purchase.priceCalculation), purchase.scale);
}

/** Número de paquetes: en las compras «por unidad», las unidades; en el resto, 1. */
export function purchaseUnits(purchase: PurchaseData): number {
  if (!isPerUnitPurchase(purchase.priceCalculation)) {
    return 1;
  }
  const units = toNumber(purchase.units);
  return units > 0 ? units : Math.max(1, purchase.materialIds?.length ?? 0);
}

/** Precio por unidad base (€/g, €/l, €/u, €/m, €/m²). 0 si faltan datos. */
export function purchaseUnitPrice(purchase: PurchaseData): number {
  const quantity = purchaseQuantityPerMaterial(purchase) * purchaseUnits(purchase);
  const total = toNumber(purchase.totalPrice);
  return quantity > 0 && total > 0 ? roundTo(total / quantity, 6) : 0;
}

/** Lo que una compra suma al stock. Vacío si la compra no actualiza cantidades. */
export function purchaseStockChanges(purchase: PurchaseData | undefined): StockChanges {
  const changes: StockChanges = new Map();
  if (!purchase?.updateMaterialsQuantity) {
    return changes;
  }
  const quantity = purchaseQuantityPerMaterial(purchase);
  if (quantity <= 0) {
    return changes;
  }
  for (const materialId of purchase.materialIds ?? []) {
    if (materialId) {
      addChange(changes, materialId, quantity);
    }
  }
  return changes;
}

/**
 * Cambio de stock al pasar de `before` a `after`:
 * crear (`before` vacío), editar (los dos) o borrar (`after` vacío). Así editar y borrar deshacen lo anterior (L5).
 */
export function purchaseStockDelta(before: PurchaseData | undefined, after: PurchaseData | undefined): StockChanges {
  const delta = purchaseStockChanges(after);
  for (const [materialId, quantity] of purchaseStockChanges(before)) {
    addChange(delta, materialId, -quantity);
  }
  return withoutZeroChanges(delta);
}

export interface PriceRange {
  lowPrice: number;
  highPrice: number;
}

/**
 * Precio más bajo y más alto pagados por un material, según las compras que actualizan precios.
 * `undefined` si no hay ninguna: entonces se conservan los precios escritos a mano.
 */
export function materialPriceRange(materialId: string, purchases: readonly PurchaseData[]): PriceRange | undefined {
  const prices = purchases
    .filter((purchase) => purchase.updateMaterialsPrice && purchase.materialIds?.includes(materialId))
    .map(purchaseUnitPrice)
    .filter((price) => price > 0);
  if (prices.length === 0) {
    return undefined;
  }
  return { lowPrice: Math.min(...prices), highPrice: Math.max(...prices) };
}

export type PurchaseProblem =
  | { code: 'no-materials' }
  | { code: 'units-mismatch'; units: number; materials: number }
  | { code: 'duplicate-material'; materialIds: string[] }
  | { code: 'unknown-material'; materialIds: string[] }
  | { code: 'unit-mismatch'; materialIds: string[]; expected: MaterialUnit };

/** Comprueba que una compra tiene sentido antes de guardarla. Lista vacía = todo bien. */
export function validatePurchase(purchase: PurchaseData, materials: readonly IMaterial[]): PurchaseProblem[] {
  const problems: PurchaseProblem[] = [];
  const materialIds = (purchase.materialIds ?? []).filter(Boolean);
  if (materialIds.length === 0) {
    return [{ code: 'no-materials' }];
  }
  if (isPerUnitPurchase(purchase.priceCalculation) && toNumber(purchase.units) !== materialIds.length) {
    problems.push({ code: 'units-mismatch', units: toNumber(purchase.units), materials: materialIds.length });
  }
  const duplicates = [...new Set(materialIds.filter((id, index) => materialIds.indexOf(id) !== index))];
  if (duplicates.length > 0) {
    problems.push({ code: 'duplicate-material', materialIds: duplicates });
  }
  const byId = new Map(materials.map((material) => [material.id, material]));
  const unknown = materialIds.filter((id) => !byId.has(id));
  if (unknown.length > 0) {
    problems.push({ code: 'unknown-material', materialIds: unknown });
  }
  const expected = materialUnitOfPurchase(purchase.priceCalculation);
  if (expected) {
    const wrongUnit = materialIds.filter((id) => byId.has(id) && byId.get(id)?.priceCalculation !== expected);
    if (wrongUnit.length > 0) {
      problems.push({ code: 'unit-mismatch', materialIds: [...new Set(wrongUnit)], expected });
    }
  }
  return problems;
}
