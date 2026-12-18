import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PRICING, estimatedCostOf, normalizePricing, orderPricing, pricingHelp, suggestedPriceOf, toolUseCost, variantCost,
  variantPricing,
} from 'src/libs/domain';
import { material, tool, variant } from './factories';

const materials = [
  material({ id: 'resina', lowPrice: 0.02, highPrice: 0.025 }),
  material({ id: 'anilla', priceCalculation: 'u', highPrice: 0.1 }),
];
const tools = [tool({ id: 'molde', usePrice: 0.5 })];
const earring = variant({
  id: 'v',
  materials: [
    { materialId: 'resina', scale: 'g', quantity: 50, normalizedQuantity: 50 },
    { materialId: 'anilla', scale: 'u', quantity: 2, normalizedQuantity: 2 },
  ],
  tools: ['molde'],
});

describe('coste de una pieza', () => {
  it('materiales al precio más alto pagado más el uso de las herramientas', () => {
    expect(variantCost(earring, materials, tools)).toEqual({
      materialsCost: 1.45, // 50 g × 0,025 + 2 × 0,10
      toolsCost: 0.5,
      cost: 1.95,
      missingMaterialIds: [],
      missingToolIds: [],
    });
  });

  it('coste con imprevistos y PVP sugerido (×1,1 y ×3 por defecto)', () => {
    const pricing = variantPricing(earring, materials, tools);
    expect(pricing.estimatedCost).toBe(2.15); // 1,95 × 1,1 = 2,145
    expect(pricing.suggestedPrice).toBe(6.44); // 1,95 × 1,1 × 3 = 6,435
  });

  it('avisa de los materiales y herramientas borrados en vez de ignorarlos en silencio (L10)', () => {
    const cost = variantCost(
      { materials: [...earring.materials, { materialId: 'borrado', scale: 'g', quantity: 1 }], tools: ['molde', 'roto'] },
      materials, tools,
    );
    expect(cost.cost).toBe(1.95);
    expect(cost.missingMaterialIds).toEqual(['borrado']);
    expect(cost.missingToolIds).toEqual(['roto']);
  });

  it('una herramienta repetida cuenta una vez', () => {
    expect(variantCost({ materials: [], tools: ['molde', 'molde'] }, [], tools).cost).toBe(0.5);
  });

  it('calcula la cantidad desde la escala si la variante no la tenía guardada', () => {
    expect(variantCost({ materials: [{ materialId: 'resina', scale: 'kg', quantity: 0.1 }], tools: [] }, materials, []).cost).toBe(2.5);
  });
});

describe('ajustes de precio (L19)', () => {
  it('se pueden cambiar el % de imprevistos y el multiplicador', () => {
    const settings = { contingencyPercent: 20, markup: 2.5 };
    expect(estimatedCostOf(10, settings)).toBe(12);
    expect(suggestedPriceOf(10, settings)).toBe(30);
  });

  it('los valores sin sentido vuelven a los de por defecto', () => {
    expect(normalizePricing(undefined)).toEqual(DEFAULT_PRICING);
    expect(normalizePricing({ contingencyPercent: -5, markup: 0 })).toEqual(DEFAULT_PRICING);
    expect(normalizePricing({ contingencyPercent: Number.NaN, markup: 1000 })).toEqual(DEFAULT_PRICING);
    expect(normalizePricing({ contingencyPercent: 0, markup: 2 })).toEqual({ contingencyPercent: 0, markup: 2 });
  });

  it('precio de un encargo', () => {
    expect(orderPricing(10)).toEqual({ cost: 10, estimatedCost: 11, price: 33, estimatedProfit: 22 });
  });
});

describe('uso de una herramienta', () => {
  it('usa el precio por uso guardado', () => {
    expect(toolUseCost(tool({ id: 't', usePrice: 0.25 }))).toBe(0.25);
  });

  it('si no lo tiene, reparte el precio entre los usos para amortizarla', () => {
    expect(toolUseCost(tool({ id: 't', price: 30, amortizationUses: 60 }))).toBe(0.5);
    expect(toolUseCost(tool({ id: 't', price: 30 }))).toBe(0);
  });
});

describe('lo que cuenta la ayuda del precio', () => {
  it('el ejemplo de «Cómo se calcula el precio» da lo que dice (0,89 €, 0,98 € y 2,94 €)', () => {
    const pieceMaterials = [
      material({ id: 'resina', highPrice: 29.9 / 1000 }),
      material({ id: 'ganchos', priceCalculation: 'u', highPrice: 12 / 50 }),
      material({ id: 'bolsitas', priceCalculation: 'u', highPrice: 7 / 100 }),
    ];
    const pieceTools = [tool({ id: 'molde', price: 12, amortizationUses: 100 }), tool({ id: 'pistola', price: 25, amortizationUses: 250 })];
    const earrings = variant({
      id: 'pendientes',
      materials: [
        { materialId: 'resina', scale: 'g', quantity: 4, normalizedQuantity: 4 },
        { materialId: 'ganchos', scale: 'u', quantity: 2, normalizedQuantity: 2 },
        { materialId: 'bolsitas', scale: 'u', quantity: 1, normalizedQuantity: 1 },
      ],
      tools: ['molde', 'pistola'],
    });
    expect(variantPricing(earrings, pieceMaterials, pieceTools)).toMatchObject({ cost: 0.89, estimatedCost: 0.98, suggestedPrice: 2.94 });
  });

  it('los «?» dicen los números de los ajustes', () => {
    expect(pricingHelp().estimatedCost).toContain('un 10 %');
    expect(pricingHelp().suggestedPrice).toContain('por 3.');
    const custom = pricingHelp({ contingencyPercent: 12.5, markup: 2.5 });
    expect(custom.estimatedCost).toContain('un 12,5 %');
    expect(custom.suggestedPrice).toContain('por 2,5.');
  });
});
