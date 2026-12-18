import { IMaterial } from 'src/libs/types/material.interface';
import { IOrder } from 'src/libs/types/order.interface';
import { IProduct, IProductVariant } from 'src/libs/types/product.interface';
import { IPurchase } from 'src/libs/types/purchase.interface';
import { ISale } from 'src/libs/types/sale.interface';
import { ITool } from 'src/libs/types/tool.interface';

export function material(overrides: Partial<IMaterial> & { id: string }): IMaterial {
  return {
    code: '',
    name: overrides.id,
    description: '',
    lowPrice: 0,
    highPrice: 0,
    priceCalculation: 'g',
    image: '',
    qr: '',
    categoryIds: [],
    quantity: 0,
    location: '',
    minThreshold: 0,
    obsolete: false,
    ...overrides,
  };
}

export function tool(overrides: Partial<ITool> & { id: string }): ITool {
  return {
    name: overrides.id,
    description: '',
    price: 0,
    location: '',
    electric: false,
    power: 0,
    consumption: 0,
    amortizationUses: 0,
    usePrice: 0,
    amortized: false,
    uses: 0,
    broken: false,
    image: '',
    ...overrides,
  };
}

export function purchase(overrides: Partial<IPurchase>): IPurchase {
  return {
    id: 'compra',
    name: 'C-00000001',
    number: 1,
    materialIds: [],
    description: '',
    seller: { name: 'Tienda', url: '' },
    quantity: 0,
    totalPrice: 0,
    relativePrice: 0,
    units: null,
    priceCalculation: 'g',
    date: new Date(2026, 11, 1),
    updateMaterialsPrice: true,
    updateMaterialsQuantity: true,
    scale: 'g',
    ...overrides,
  };
}

export function variant(overrides: Partial<IProductVariant> & { id: string }): IProductVariant {
  return {
    name: overrides.id,
    description: '',
    materials: [],
    tools: [],
    image: '',
    ...overrides,
  };
}

export function product(overrides: Partial<IProduct> & { id: string }): IProduct {
  return {
    name: overrides.id,
    description: '',
    variants: [],
    image: '',
    ...overrides,
  };
}

export function sale(overrides: Partial<ISale> & { id: string }): ISale {
  return {
    name: overrides.id,
    number: 1,
    products: [],
    units: 0,
    price: 0,
    profit: 0,
    salesDate: new Date(2026, 11, 1),
    ...overrides,
  };
}

export function order(overrides: Partial<IOrder> & { id: string }): IOrder {
  return {
    name: overrides.id,
    number: 1,
    client: '',
    description: '',
    products: [],
    price: 0,
    costPrice: 0,
    estimatedCostPrice: 0,
    paid: false,
    paidment: 0,
    estimatedProfit: 0,
    profit: 0,
    estimatedDeliveryDate: new Date(2026, 11, 31),
    ...overrides,
  };
}
