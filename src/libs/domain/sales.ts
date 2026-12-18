import { IOrder } from 'src/libs/types/order.interface';
import { IProduct } from 'src/libs/types/product.interface';
import { ISale } from 'src/libs/types/sale.interface';
import { firstValue, roundMoney, toNumber } from './numbers';

export type SaleData = Partial<Pick<ISale, 'products'>>;
export type OrderData = Partial<Pick<IOrder, 'products' | 'paid'>>;

/**
 * Unidades vendidas de cada variante, contadas desde cero: todas las ventas y los encargos pagados.
 * Como se recalcula siempre entero, crear, editar o borrar una venta o un encargo no puede descuadrarlo (L3, L4, L5, L11).
 */
export function unitsSoldByVariant(sales: readonly SaleData[], orders: readonly OrderData[]): Map<string, number> {
  const sold = new Map<string, number>();
  const add = (variantId: string | undefined, units: unknown) => {
    const amount = toNumber(units);
    if (variantId && amount > 0) {
      sold.set(variantId, (sold.get(variantId) ?? 0) + amount);
    }
  };
  for (const sale of sales) {
    for (const line of sale.products ?? []) {
      add(firstValue(line.productVariant as string | string[]), line.units);
    }
  }
  for (const order of orders) {
    if (!order.paid) {
      continue;
    }
    for (const line of order.products ?? []) {
      add(firstValue(line.productVariantId as string | string[]), line.quantity);
    }
  }
  return sold;
}

export interface UnitsSoldUpdate {
  productId: string;
  variantId: string;
  unitsSold: number;
}

/** Variantes cuyo «unidades vendidas» guardado no coincide con las ventas y encargos. */
export function unitsSoldUpdates(
  products: readonly IProduct[],
  sales: readonly SaleData[],
  orders: readonly OrderData[],
): UnitsSoldUpdate[] {
  const sold = unitsSoldByVariant(sales, orders);
  const updates: UnitsSoldUpdate[] = [];
  for (const product of products) {
    for (const variant of product.variants ?? []) {
      const unitsSold = sold.get(variant.id) ?? 0;
      if (toNumber(variant.unitsSold) !== unitsSold) {
        updates.push({ productId: product.id, variantId: variant.id, unitsSold });
      }
    }
  }
  return updates;
}

/** Beneficio de una línea de venta: lo cobrado menos el coste con imprevistos de las piezas. */
export function saleLineProfit(price: number, units: number, estimatedUnitCost: number): number {
  return roundMoney(toNumber(price) - toNumber(estimatedUnitCost) * toNumber(units));
}

/** Precio de cada pieza de una línea de venta. */
export function saleUnitPrice(price: number, units: number): number {
  const pieces = toNumber(units);
  return pieces > 0 ? roundMoney(toNumber(price) / pieces) : 0;
}

export interface SaleTotals {
  units: number;
  price: number;
  profit: number;
}

export function saleTotals(lines: readonly { units?: number | null; price?: number | null; profit?: number | null }[]): SaleTotals {
  return lines.reduce<SaleTotals>((totals, line) => ({
    units: totals.units + toNumber(line.units),
    price: roundMoney(totals.price + toNumber(line.price)),
    profit: roundMoney(totals.profit + toNumber(line.profit)),
  }), { units: 0, price: 0, profit: 0 });
}

/** Beneficio de un encargo entregado: lo cobrado menos el coste con imprevistos. */
export function orderProfit(order: Pick<IOrder, 'paidment' | 'estimatedCostPrice'>): number {
  return roundMoney(toNumber(order.paidment) - toNumber(order.estimatedCostPrice));
}

/** Piezas de un encargo, por producto y variante, para registrarlas como producción. */
export function orderLines(order: Pick<IOrder, 'products'>): { productId: string; variantId: string; units: number }[] {
  return (order.products ?? [])
    .map((line) => ({
      productId: firstValue(line.productId as string | string[]) ?? '',
      variantId: firstValue(line.productVariantId as string | string[]) ?? '',
      units: toNumber(line.quantity),
    }))
    .filter((line) => line.productId && line.variantId && line.units > 0);
}
