import { IMaterial } from 'src/libs/types/material.interface';
import { IProductMaterial, IProductVariant } from 'src/libs/types/product.interface';
import { ITool } from 'src/libs/types/tool.interface';
import { firstValue, formatNumber, roundMoney, toNumber } from './numbers';
import { toBaseQuantity } from './units';

/** Cómo se pasa del coste al precio de venta sugerido. Se cambia en «Ajustes». */
export interface PricingSettings {
  /** Se suma al coste para cubrir imprevistos (pegamento, roturas, luz...). En %. */
  contingencyPercent: number;
  /** El PVP sugerido es el coste con imprevistos multiplicado por este número. */
  markup: number;
}

export const DEFAULT_PRICING: Readonly<PricingSettings> = Object.freeze({ contingencyPercent: 10, markup: 3 });

export const PRICING_LIMITS = Object.freeze({
  contingencyPercent: { min: 0, max: 500 },
  markup: { min: 1, max: 20 },
});

/** Ajustes de precio válidos; lo que falte o no tenga sentido toma el valor por defecto. */
export function normalizePricing(value?: Partial<PricingSettings> | null): PricingSettings {
  const contingency = Number(value?.contingencyPercent);
  const markup = Number(value?.markup);
  const { contingencyPercent: c, markup: m } = PRICING_LIMITS;
  return {
    contingencyPercent: Number.isFinite(contingency) && contingency >= c.min && contingency <= c.max
      ? contingency : DEFAULT_PRICING.contingencyPercent,
    markup: Number.isFinite(markup) && markup >= m.min && markup <= m.max ? markup : DEFAULT_PRICING.markup,
  };
}

/** Lo que cuesta usar una herramienta una vez: su precio repartido entre los usos para amortizarla. */
export function toolUseCost(tool: Pick<ITool, 'usePrice' | 'price' | 'amortizationUses'>): number {
  const usePrice = toNumber(tool.usePrice);
  if (usePrice > 0) {
    return usePrice;
  }
  const uses = toNumber(tool.amortizationUses);
  return uses > 0 ? toNumber(tool.price) / uses : 0;
}

/** Cantidad de un material que lleva una pieza, en la unidad base del material. */
export function variantMaterialQuantity(line: IProductMaterial, material?: Pick<IMaterial, 'priceCalculation'>): number {
  // Se guarda al crear la variante; las variantes antiguas pueden no tenerla.
  const normalized = toNumber(line.normalizedQuantity);
  if (normalized > 0) {
    return normalized;
  }
  return toBaseQuantity(line.quantity, material?.priceCalculation, firstValue(line.scale as string | string[]));
}

export interface VariantCost {
  materialsCost: number;
  toolsCost: number;
  /** Materiales + herramientas. */
  cost: number;
  /**
   * Materiales y herramientas de la receta que ya no existen. Si hay alguno, el coste sale
   * **más barato de lo real** (L10) y hay que avisar.
   */
  missingMaterialIds: string[];
  missingToolIds: string[];
}

export interface VariantPricing extends VariantCost {
  /** Coste con el % de imprevistos. */
  estimatedCost: number;
  /** PVP sugerido. */
  suggestedPrice: number;
}

/** Coste de una pieza: cada material al precio más alto pagado, más el uso de cada herramienta. */
export function variantCost(
  variant: Pick<IProductVariant, 'materials' | 'tools'>,
  materials: readonly IMaterial[],
  tools: readonly ITool[],
): VariantCost {
  const materialsById = new Map(materials.map((material) => [material.id, material]));
  const toolsById = new Map(tools.map((tool) => [tool.id, tool]));
  let materialsCost = 0;
  let toolsCost = 0;
  const missingMaterialIds: string[] = [];
  const missingToolIds: string[] = [];
  for (const line of variant.materials ?? []) {
    const material = materialsById.get(line.materialId);
    if (!material) {
      missingMaterialIds.push(line.materialId);
      continue;
    }
    materialsCost += toNumber(material.highPrice) * variantMaterialQuantity(line, material);
  }
  for (const toolId of [...new Set(variant.tools ?? [])]) {
    const tool = toolsById.get(toolId);
    if (!tool) {
      missingToolIds.push(toolId);
      continue;
    }
    toolsCost += toolUseCost(tool);
  }
  return {
    materialsCost: roundMoney(materialsCost),
    toolsCost: roundMoney(toolsCost),
    cost: roundMoney(materialsCost + toolsCost),
    missingMaterialIds,
    missingToolIds,
  };
}

/** Coste con imprevistos. */
export function estimatedCostOf(cost: number, settings: PricingSettings = DEFAULT_PRICING): number {
  return roundMoney(toNumber(cost) * (1 + settings.contingencyPercent / 100));
}

/** PVP sugerido: coste con imprevistos × multiplicador. */
export function suggestedPriceOf(cost: number, settings: PricingSettings = DEFAULT_PRICING): number {
  return roundMoney(toNumber(cost) * (1 + settings.contingencyPercent / 100) * settings.markup);
}

export function variantPricing(
  variant: Pick<IProductVariant, 'materials' | 'tools'>,
  materials: readonly IMaterial[],
  tools: readonly ITool[],
  settings: PricingSettings = DEFAULT_PRICING,
): VariantPricing {
  const cost = variantCost(variant, materials, tools);
  return {
    ...cost,
    estimatedCost: estimatedCostOf(cost.cost, settings),
    suggestedPrice: suggestedPriceOf(cost.cost, settings),
  };
}

export interface OrderPricing {
  cost: number;
  estimatedCost: number;
  price: number;
  estimatedProfit: number;
}

/** Precio sugerido de un encargo a partir del coste de sus piezas. */
export function orderPricing(cost: number, settings: PricingSettings = DEFAULT_PRICING): OrderPricing {
  const estimatedCost = estimatedCostOf(cost, settings);
  const price = suggestedPriceOf(cost, settings);
  return {
    cost: roundMoney(cost),
    estimatedCost,
    price,
    estimatedProfit: roundMoney(price - estimatedCost),
  };
}

export interface PricingHelp {
  cost: string;
  estimatedCost: string;
  suggestedPrice: string;
}

/** Explicaciones cortas (para los «?») de los números de precio, con los ajustes que haya. */
export function pricingHelp(settings: PricingSettings = DEFAULT_PRICING): PricingHelp {
  return {
    cost: 'Sus materiales, al precio más caro que has pagado, más el coste por uso de las herramientas.',
    estimatedCost: `El coste más un ${formatNumber(settings.contingencyPercent)} % por lo que se pierde o sale mal. Se cambia en «Ajustes».`,
    suggestedPrice: `El coste con imprevistos por ${formatNumber(settings.markup)}. Es solo una ayuda: el precio lo decides tú.`,
  };
}
