import { IMaterial } from 'src/libs/types/material.interface';
import { IProductVariant } from 'src/libs/types/product.interface';
import { ITool } from 'src/libs/types/tool.interface';
import { roundQuantity, toNumber } from './numbers';
import { formatQuantity } from './units';
import { variantMaterialQuantity } from './pricing';
import { addChange, applyStockChanges, StockChanges, StockResult, withoutZeroChanges } from './stock';

export interface ProductionItem {
  productId: string;
  variant: Pick<IProductVariant, 'id' | 'materials' | 'tools' | 'unitsProduced'>;
  units: number;
}

export interface ToolUseUpdate {
  id: string;
  uses: number;
  amortized: boolean;
}

export interface VariantProducedUpdate {
  productId: string;
  variantId: string;
  unitsProduced: number;
}

export interface ProductionPlan extends StockResult {
  toolUpdates: ToolUseUpdate[];
  /** Herramientas que ya no existen: no se cuentan sus usos. */
  missingToolIds: string[];
  variantUpdates: VariantProducedUpdate[];
}

/** Material que gastan las piezas (cantidades negativas, listas para `applyStockChanges`). */
export function productionStockChanges(items: readonly ProductionItem[], materials: readonly IMaterial[]): StockChanges {
  const materialsById = new Map(materials.map((material) => [material.id, material]));
  const changes: StockChanges = new Map();
  for (const item of items) {
    const units = toNumber(item.units);
    for (const line of item.variant.materials ?? []) {
      const perPiece = variantMaterialQuantity(line, materialsById.get(line.materialId));
      addChange(changes, line.materialId, -roundQuantity(perPiece * units));
    }
  }
  return withoutZeroChanges(changes);
}

/**
 * Qué cambia al fabricar piezas: baja el stock de sus materiales (nunca por debajo de 0),
 * suben los usos de las herramientas y las unidades producidas de cada variante.
 * No modifica nada: devuelve los cambios y los avisos (falta stock, materiales o herramientas borrados).
 */
export function planProduction(
  items: readonly ProductionItem[],
  materials: readonly IMaterial[],
  tools: readonly ITool[],
): ProductionPlan {
  const validItems = items.filter((item) => toNumber(item.units) > 0);
  const stock = applyStockChanges(materials, productionStockChanges(validItems, materials));

  const toolsById = new Map(tools.map((tool) => [tool.id, tool]));
  const usesByTool = new Map<string, number>();
  const missingToolIds = new Set<string>();
  const producedByVariant = new Map<string, VariantProducedUpdate>();

  for (const item of validItems) {
    const units = toNumber(item.units);
    for (const toolId of new Set(item.variant.tools ?? [])) {
      if (toolsById.has(toolId)) {
        usesByTool.set(toolId, (usesByTool.get(toolId) ?? 0) + units);
      } else {
        missingToolIds.add(toolId);
      }
    }
    const previous = producedByVariant.get(item.variant.id);
    producedByVariant.set(item.variant.id, {
      productId: item.productId,
      variantId: item.variant.id,
      unitsProduced: (previous?.unitsProduced ?? toNumber(item.variant.unitsProduced)) + units,
    });
  }

  const toolUpdates: ToolUseUpdate[] = [...usesByTool].map(([id, extraUses]) => {
    const tool = toolsById.get(id) as ITool;
    const uses = toNumber(tool.uses) + extraUses;
    const amortizationUses = toNumber(tool.amortizationUses);
    return { id, uses, amortized: amortizationUses > 0 ? uses >= amortizationUses : !!tool.amortized };
  });

  return {
    ...stock,
    toolUpdates,
    missingToolIds: [...missingToolIds],
    variantUpdates: [...producedByVariant.values()],
  };
}

/** Avisos para enseñar antes de registrar una producción. Vacío si todo está bien. */
export function describeProductionProblems(plan: ProductionPlan, materials: readonly IMaterial[]): string[] {
  const unitOf = new Map(materials.map((material) => [material.id, material.priceCalculation]));
  const messages = plan.shortfalls.map((shortfall) =>
    `Hacen falta ${formatQuantity(shortfall.requested, unitOf.get(shortfall.materialId))} de «${shortfall.name}» `
    + `y solo hay ${formatQuantity(shortfall.available, unitOf.get(shortfall.materialId))}: se quedará a 0.`);
  const missingMaterials = plan.missingMaterialIds.length;
  if (missingMaterials > 0) {
    messages.push(missingMaterials === 1
      ? 'La pieza lleva un material que ya no existe: no se puede descontar.'
      : `La pieza lleva ${missingMaterials} materiales que ya no existen: no se pueden descontar.`);
  }
  const missingTools = plan.missingToolIds.length;
  if (missingTools > 0) {
    messages.push(missingTools === 1
      ? 'La pieza usa una herramienta que ya no existe: no se cuenta su uso.'
      : `La pieza usa ${missingTools} herramientas que ya no existen: no se cuentan sus usos.`);
  }
  return messages;
}
