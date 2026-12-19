/**
 * Datos de demostración de un taller de resina: materiales, herramientas, compras, productos, clientes,
 * encargos y ventas creíbles, con fechas relativas a `today` (encargos para hoy, retrasados, próximos...).
 *
 * Los precios, costes, PVP y beneficios se calculan con el núcleo de negocio, así que cuadran entre sí.
 * Se usan en las pruebas de extremo a extremo y para hacer las capturas de la ayuda.
 */
import { orderPricing, variantPricing } from 'src/libs/domain/pricing';
import { materialPriceRange, purchaseUnitPrice } from 'src/libs/domain/purchases';
import { saleLineProfit, saleTotals, saleUnitPrice } from 'src/libs/domain/sales';
import { roundMoney } from 'src/libs/domain/numbers';
import { toBaseQuantity } from 'src/libs/domain/units';
import { ICategory } from 'src/libs/types/category.interface';
import { IBirthday, IClient } from 'src/libs/types/client.interface';
import { IMaterial } from 'src/libs/types/material.interface';
import { IOrder } from 'src/libs/types/order.interface';
import { IProduct, IProductVariant } from 'src/libs/types/product.interface';
import { IPurchase } from 'src/libs/types/purchase.interface';
import { ISale } from 'src/libs/types/sale.interface';
import { ITool } from 'src/libs/types/tool.interface';

export interface DemoData {
  categories: ICategory[];
  materials: IMaterial[];
  tools: ITool[];
  purchases: IPurchase[];
  products: IProduct[];
  clients: IClient[];
  orders: IOrder[];
  sales: ISale[];
}

/** Ids fijos, para poder buscarlos en las pruebas. */
export const DEMO = {
  material: {
    resina: 'demo-mat-resina',
    resinaUv: 'demo-mat-resina-uv',
    pigmentoAzul: 'demo-mat-pigmento-azul',
    pigmentoDorado: 'demo-mat-pigmento-dorado',
    pigmentoPerla: 'demo-mat-pigmento-perla',
    panDeOro: 'demo-mat-pan-de-oro',
    ganchos: 'demo-mat-ganchos',
    cadena: 'demo-mat-cadena',
    flores: 'demo-mat-flores',
    bolsitas: 'demo-mat-bolsitas',
  },
  tool: {
    pistola: 'demo-her-pistola',
    moldeGota: 'demo-her-molde-gota',
    moldePosavasos: 'demo-her-molde-posavasos',
    lampara: 'demo-her-lampara',
  },
  product: { pendientes: 'demo-pro-pendientes', posavasos: 'demo-pro-posavasos', colgante: 'demo-pro-colgante' },
  variant: {
    pendientesAzul: 'demo-var-pendientes-azul',
    pendientesOro: 'demo-var-pendientes-oro',
    posavasosAzul: 'demo-var-posavasos-azul',
    posavasosDorado: 'demo-var-posavasos-dorado',
    colgante: 'demo-var-colgante',
  },
  client: { carmen: 'demo-cli-carmen', lucia: 'demo-cli-lucia', ana: 'demo-cli-ana' },
} as const;

const M = DEMO.material;
const T = DEMO.tool;
const P = DEMO.product;
const V = DEMO.variant;
const C = DEMO.client;

/** Un cumpleaños (día y mes) que cae a `offset` días de `today`. */
function birthdayIn(today: Date, offset: number): IBirthday {
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
  return { day: date.getDate(), month: date.getMonth() + 1 };
}

/** Fecha guardada como día (medianoche UTC), a `offset` días de `today`. */
function day(today: Date, offset: number): Date {
  return new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() + offset));
}

function numbered(prefix: string, number: number) {
  return { number, name: `${prefix}-${String(number).padStart(8, '0')}` };
}

export function demoData(today = new Date()): DemoData {
  const categories: ICategory[] = [
    { id: 'demo-cat-resinas', name: 'Resinas y pigmentos', description: 'Todo lo que se mezcla', icon: '', color: '' },
    { id: 'demo-cat-fornituras', name: 'Fornituras', description: 'Ganchos, cadenas y cierres', icon: '', color: '' },
    { id: 'demo-cat-decoracion', name: 'Decoración', description: 'Lo que va dentro de la resina', icon: '', color: '' },
    { id: 'demo-cat-embalaje', name: 'Embalaje', description: 'Para entregar las piezas', icon: '', color: '' },
  ];

  const material = (id: string, name: string, unit: IMaterial['priceCalculation'], quantity: number, minThreshold: number,
    categoryId: string, location: string, description = ''): IMaterial => ({
    id, code: '', name, description, lowPrice: 0, highPrice: 0, priceCalculation: unit, image: '', qr: '',
    categoryIds: [categoryId], quantity, location, minThreshold, obsolete: false,
  });
  // Cantidades actuales: lo comprado menos lo gastado. Los ganchos y el pigmento azul están por debajo del mínimo.
  const materials: IMaterial[] = [
    material(M.resina, 'Resina epoxi cristal', 'g', 1640, 500, 'demo-cat-resinas', 'Estantería alta', 'Kit A+B, se mezcla 1:1'),
    material(M.resinaUv, 'Resina UV', 'l', 0.07, 0.03, 'demo-cat-resinas', 'Estantería alta'),
    material(M.pigmentoAzul, 'Pigmento azul océano', 'g', 4, 5, 'demo-cat-resinas', 'Caja de pigmentos'),
    material(M.pigmentoDorado, 'Pigmento dorado', 'g', 8.5, 5, 'demo-cat-resinas', 'Caja de pigmentos'),
    material(M.pigmentoPerla, 'Pigmento blanco perla', 'g', 9, 5, 'demo-cat-resinas', 'Caja de pigmentos'),
    material(M.panDeOro, 'Pan de oro (hojas)', 'u', 84, 20, 'demo-cat-decoracion', 'Carpeta de láminas'),
    material(M.ganchos, 'Ganchos de pendiente de plata', 'u', 12, 20, 'demo-cat-fornituras', 'Organizador pequeño', 'Plata de ley 925'),
    material(M.cadena, 'Cadena dorada fina', 'm', 3.2, 1, 'demo-cat-fornituras', 'Organizador pequeño'),
    material(M.flores, 'Flores secas variadas', 'u', 34, 10, 'demo-cat-decoracion', 'Caja de flores'),
    material(M.bolsitas, 'Bolsitas de organza', 'u', 62, 20, 'demo-cat-embalaje', 'Cajón de embalaje'),
  ];

  const purchaseRows: [number, string[], IPurchase['priceCalculation'], number, string, number, number | null, string, string][] = [
    // [días, materiales, modo, cantidad, escala, precio total, unidades, tienda, descripción]
    [-60, [M.resina], 'g', 1, 'kg', 29.9, null, 'Resinas del Sur', 'Kit de 1 kg'],
    [-45, [M.pigmentoAzul, M.pigmentoDorado, M.pigmentoPerla], 'g/u', 10, 'g', 8.97, 3, 'Resinas del Sur', 'Pack de 3 pigmentos de 10 g'],
    [-45, [M.ganchos], 'u', 50, '', 12, null, 'Fornituras Online', 'Bolsa de 50 ganchos'],
    [-30, [M.panDeOro], 'u', 100, '', 6.5, null, 'Mercería del barrio', 'Librillo de 100 hojas'],
    [-30, [M.cadena], 'm', 5, 'm', 9, null, 'Fornituras Online', 'Rollo de 5 m'],
    [-20, [M.resina], 'g', 1.5, 'kg', 39.9, null, 'Resinas del Sur', 'Kit de 1,5 kg en oferta'],
    [-15, [M.flores], 'u', 40, '', 7.2, null, 'Mercado de artesanía', ''],
    [-10, [M.bolsitas], 'u', 100, '', 7, null, 'Mercería del barrio', ''],
    [-5, [M.resinaUv], 'l', 100, 'ml', 11.5, null, 'Resinas del Sur', 'Bote de 100 ml'],
  ];
  const purchases: IPurchase[] = purchaseRows.map(([offset, materialIds, mode, quantity, scale, totalPrice, units, seller, description], index) => {
    const purchase: IPurchase = {
      id: `demo-com-${index + 1}`,
      ...numbered('C', index + 1),
      materialIds,
      description,
      seller: { name: seller, url: '' },
      quantity,
      totalPrice,
      relativePrice: 0,
      units,
      priceCalculation: mode,
      date: day(today, offset),
      updateMaterialsPrice: true,
      updateMaterialsQuantity: true,
      scale,
    };
    purchase.relativePrice = purchaseUnitPrice(purchase);
    return purchase;
  });
  for (const item of materials) {
    Object.assign(item, materialPriceRange(item.id, purchases));
  }

  const tool = (id: string, name: string, price: number, amortizationUses: number, uses: number, power = 0): ITool => ({
    id, name, description: '', price, location: 'Cajón de herramientas', electric: power > 0, power,
    consumption: power / 1000, amortizationUses, usePrice: roundMoney(price / amortizationUses), amortized: uses >= amortizationUses,
    uses, broken: false, image: '',
  });
  const tools: ITool[] = [
    tool(T.pistola, 'Pistola de calor', 25, 250, 48, 2000),
    tool(T.moldeGota, 'Molde de silicona de gotas', 12, 100, 36),
    tool(T.moldePosavasos, 'Molde de posavasos redondo', 15, 80, 14),
    tool(T.lampara, 'Lámpara UV', 30, 300, 6, 36),
  ];

  const line = (materialId: string, quantity: number, scale: string) => {
    const unit = materials.find((item) => item.id === materialId)!.priceCalculation;
    return { materialId, scale, quantity, normalizedQuantity: toBaseQuantity(quantity, unit, scale) };
  };
  const variant = (id: string, name: string, description: string, lines: IProductVariant['materials'], toolIds: string[],
    unitsProduced: number): IProductVariant => ({ id, name, description, materials: lines, tools: toolIds, image: '', unitsProduced, unitsSold: 0 });
  const products: IProduct[] = [
    {
      id: P.pendientes, name: 'Pendientes de gota', description: 'Pendientes de resina con forma de gota', image: '',
      variants: [
        variant(V.pendientesAzul, 'Azul océano', 'Gota azul con brillo', [
          line(M.resina, 4, 'g'), line(M.pigmentoAzul, 0.1, 'g'), line(M.ganchos, 2, 'u'), line(M.bolsitas, 1, 'u'),
        ], [T.moldeGota, T.pistola], 20),
        variant(V.pendientesOro, 'Con pan de oro', 'Gota transparente con pan de oro', [
          line(M.resina, 4, 'g'), line(M.panDeOro, 1, 'u'), line(M.ganchos, 2, 'u'), line(M.bolsitas, 1, 'u'),
        ], [T.moldeGota, T.pistola], 12),
      ],
    },
    {
      id: P.posavasos, name: 'Posavasos', description: 'Posavasos redondos de 10 cm', image: '',
      variants: [
        variant(V.posavasosAzul, 'Azul y blanco', 'Efecto ola', [
          line(M.resina, 80, 'g'), line(M.pigmentoAzul, 0.5, 'g'), line(M.pigmentoPerla, 0.5, 'g'),
        ], [T.moldePosavasos, T.pistola], 8),
        variant(V.posavasosDorado, 'Dorado', '', [line(M.resina, 80, 'g'), line(M.pigmentoDorado, 1, 'g')],
          [T.moldePosavasos, T.pistola], 6),
      ],
    },
    {
      id: P.colgante, name: 'Colgante de flores', description: 'Flores secas dentro de resina', image: '',
      variants: [
        variant(V.colgante, 'Con cadena dorada', 'Cadena de 45 cm', [
          line(M.resinaUv, 5, 'ml'), line(M.flores, 2, 'u'), line(M.cadena, 45, 'cm'), line(M.bolsitas, 1, 'u'),
        ], [T.lampara], 6),
      ],
    },
  ];
  const variantsById = new Map(products.flatMap((product) => product.variants.map((item) => [item.id, { product, variant: item }] as const)));
  const pricingOf = (variantId: string) => variantPricing(variantsById.get(variantId)!.variant, materials, tools);

  const clients: IClient[] = [
    // Cumple años dentro de 2 días: sale en el inicio.
    { id: C.carmen, name: 'Carmen López', alias: 'Carmen, la vecina', kind: 'person', phone: '600 123 456',
      birthday: birthdayIn(today, 2), source: 'word-of-mouth', ringSize: '15' },
    { id: C.lucia, name: 'Lucía Martín', alias: 'Tienda de regalos de Lucía', kind: 'shop', taxId: 'B41000000',
      phone: '955 12 34 56', otherPhone: '600 98 76 54', email: 'tienda@ejemplo.es', instagram: 'regalosdelucia',
      address: 'Calle Mayor 3, bajo', postalCode: '41701', city: 'Dos Hermanas', province: 'Sevilla',
      birthday: birthdayIn(today, 40), source: 'fair', notes: 'Paga al recoger. Prefiere colores dorados.' },
    // Solo se sabe su nombre.
    { id: C.ana, name: 'Ana García', alias: 'Ana, de la feria de artesanía' },
  ];

  /** `price` es lo que se pactó con la clienta. */
  const order = (number: number, client: string, description: string, pieces: [string, number][], dueIn: number,
    price: number, delivered?: { paidment: number }): IOrder => {
    const cost = pieces.reduce((sum, [variantId, units]) => sum + pricingOf(variantId).cost * units, 0);
    const pricing = { ...orderPricing(cost), price };
    pricing.estimatedProfit = roundMoney(price - pricing.estimatedCost);
    const paidment = delivered?.paidment ?? 0;
    return {
      id: `demo-enc-${number}`,
      ...numbered('E', number),
      client,
      description,
      products: pieces.map(([variantId, quantity]) => ({ productId: variantsById.get(variantId)!.product.id, productVariantId: variantId, quantity })),
      price: pricing.price,
      costPrice: pricing.cost,
      estimatedCostPrice: pricing.estimatedCost,
      estimatedProfit: pricing.estimatedProfit,
      paid: !!delivered,
      paidment,
      profit: delivered ? roundMoney(paidment - pricing.estimatedCost) : 0,
      estimatedDeliveryDate: day(today, dueIn),
      ...(delivered ? { deliveryDate: day(today, dueIn), productionRegistered: true } : {}),
    };
  };
  const orders: IOrder[] = [
    order(1, C.lucia, 'Seis posavasos dorados para la tienda', [[V.posavasosDorado, 6]], -12, 60, { paidment: 60 }),
    order(2, C.ana, 'Colgante de flores con cadena larga', [[V.colgante, 1]], -2, 22),
    order(3, C.lucia, 'Pendientes con pan de oro para el escaparate', [[V.pendientesOro, 4]], 0, 56),
    order(4, C.carmen, 'Pendientes azules para el cumpleaños de su hija', [[V.pendientesAzul, 2]], 3, 30),
  ];

  const sale = (number: number, offset: number, lines: [string, number, number][]): ISale => {
    const products = lines.map(([variantId, units, price]) => ({
      product: variantsById.get(variantId)!.product.id,
      productVariant: variantId,
      units,
      price,
      unitPrice: saleUnitPrice(price, units),
      profit: saleLineProfit(price, units, pricingOf(variantId).estimatedCost),
    }));
    return { id: `demo-ven-${number}`, ...numbered('V', number), products, ...saleTotals(products), salesDate: day(today, offset) };
  };
  const sales: ISale[] = [
    sale(1, -25, [[V.pendientesAzul, 3, 45], [V.posavasosAzul, 2, 24]]),
    sale(2, -8, [[V.pendientesOro, 2, 36], [V.colgante, 1, 22]]),
    sale(3, -1, [[V.pendientesAzul, 1, 15]]),
  ];

  return { categories, materials, tools, purchases, products, clients, orders, sales };
}
