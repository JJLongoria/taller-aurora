import { IMaterial } from 'src/libs/types/material.interface';
import { IOrder } from 'src/libs/types/order.interface';
import { IProduct } from 'src/libs/types/product.interface';
import { IPurchase } from 'src/libs/types/purchase.interface';
import { ISale } from 'src/libs/types/sale.interface';
import { ITool } from 'src/libs/types/tool.interface';
import { DateLike, daysBetween, sameMonth } from './dates';
import { roundMoney, toNumber } from './numbers';
import { unitsSoldByVariant } from './sales';
import { needsRestock } from './stock';

/** Cuántos elementos enseña cada lista del resumen. */
export const SUMMARY_LIST_SIZE = 5;
/** «Próximos encargos»: los que se entregan de hoy a dentro de estos días. */
export const UPCOMING_ORDER_DAYS = 7;

export interface SummaryInput {
  purchases: readonly (Pick<IPurchase, 'totalPrice'> & Partial<Pick<IPurchase, 'date'>>)[];
  tools: readonly Pick<ITool, 'price'>[];
  sales: readonly ISale[];
  orders: readonly IOrder[];
  materials: readonly IMaterial[];
  products: readonly IProduct[];
  today: DateLike;
}

export interface DueOrder {
  order: IOrder;
  /** Días hasta la entrega: 0 hoy, negativo si va con retraso. */
  days: number;
}

export interface TopProduct {
  product: IProduct;
  unitsSold: number;
}

/** Dinero de este mes. Las herramientas no tienen fecha de compra: solo cuentan en el total. */
export interface MonthSummary {
  materialExpenses: number;
  salesIncome: number;
  ordersIncome: number;
  profit: number;
}

export interface Summary {
  thisMonth: MonthSummary;
  materialExpenses: number;
  toolExpenses: number;
  totalExpenses: number;
  salesIncome: number;
  ordersIncome: number;
  totalIncome: number;
  profit: number;
  upcomingOrders: DueOrder[];
  overdueOrders: DueOrder[];
  materialsToBuy: IMaterial[];
  topProducts: TopProduct[];
}

/** Un encargo está pendiente mientras no se haya entregado ni cobrado. */
export function isPendingOrder(order: Pick<IOrder, 'paid' | 'deliveryDate'>): boolean {
  return !order.paid && !order.deliveryDate;
}

export type OrderDeliveryStatus =
  | { kind: 'delivered' }
  | { kind: 'late' | 'today' | 'soon' | 'later'; days: number }
  | { kind: 'no-date' };

/**
 * Cómo va un encargo respecto a hoy: entregado, retrasado, para hoy, pronto (en los próximos
 * `UPCOMING_ORDER_DAYS` días) o más adelante. `days` son los días que faltan (negativos si va con retraso).
 */
export function orderDeliveryStatus(order: Pick<IOrder, 'paid' | 'deliveryDate' | 'estimatedDeliveryDate'>, today: DateLike): OrderDeliveryStatus {
  if (!isPendingOrder(order)) {
    return { kind: 'delivered' };
  }
  const days = daysBetween(today, order.estimatedDeliveryDate);
  if (days === undefined) {
    return { kind: 'no-date' };
  }
  if (days < 0) return { kind: 'late', days };
  if (days === 0) return { kind: 'today', days };
  return { kind: days <= UPCOMING_ORDER_DAYS ? 'soon' : 'later', days };
}

function sum<T>(items: readonly T[], value: (item: T) => unknown): number {
  return roundMoney(items.reduce((total, item) => total + toNumber(value(item)), 0));
}

export function buildSummary(input: SummaryInput): Summary {
  const materialExpenses = sum(input.purchases, (purchase) => purchase.totalPrice);
  const toolExpenses = sum(input.tools, (tool) => tool.price);
  // Las ventas se cobran al registrarlas: cuentan todas (L6).
  const salesIncome = sum(input.sales, (sale) => sale.price);
  const ordersIncome = sum(input.orders.filter((order) => order.paid), (order) => order.paidment);
  const totalExpenses = roundMoney(materialExpenses + toolExpenses);
  const totalIncome = roundMoney(salesIncome + ordersIncome);

  const pending: DueOrder[] = input.orders
    .filter(isPendingOrder)
    .map((order) => ({ order, days: daysBetween(input.today, order.estimatedDeliveryDate) }))
    .filter((due): due is DueOrder => due.days !== undefined)
    .sort((a, b) => a.days - b.days || String(a.order.name).localeCompare(String(b.order.name)));

  const sold = unitsSoldByVariant(input.sales, input.orders);
  const topProducts = input.products
    .map((product) => ({
      product,
      unitsSold: (product.variants ?? []).reduce((total, variant) => total + (sold.get(variant.id) ?? 0), 0),
    }))
    .filter((top) => top.unitsSold > 0)
    .sort((a, b) => b.unitsSold - a.unitsSold || a.product.name.localeCompare(b.product.name))
    .slice(0, SUMMARY_LIST_SIZE);

  const monthMaterialExpenses = sum(input.purchases.filter((purchase) => sameMonth(purchase.date, input.today)), (purchase) => purchase.totalPrice);
  const monthSalesIncome = sum(input.sales.filter((sale) => sameMonth(sale.salesDate, input.today)), (sale) => sale.price);
  // Un encargo se cobra al entregarlo: cuenta en el mes de la entrega.
  const monthOrdersIncome = sum(input.orders.filter((order) => order.paid && sameMonth(order.deliveryDate, input.today)), (order) => order.paidment);

  return {
    thisMonth: {
      materialExpenses: monthMaterialExpenses,
      salesIncome: monthSalesIncome,
      ordersIncome: monthOrdersIncome,
      profit: roundMoney(monthSalesIncome + monthOrdersIncome - monthMaterialExpenses),
    },
    materialExpenses,
    toolExpenses,
    totalExpenses,
    salesIncome,
    ordersIncome,
    totalIncome,
    profit: roundMoney(totalIncome - totalExpenses),
    upcomingOrders: pending.filter((due) => due.days >= 0 && due.days <= UPCOMING_ORDER_DAYS).slice(0, SUMMARY_LIST_SIZE),
    // Los más atrasados primero.
    overdueOrders: pending.filter((due) => due.days < 0).slice(0, SUMMARY_LIST_SIZE),
    materialsToBuy: input.materials
      .filter(needsRestock)
      .sort((a, b) => a.name.localeCompare(b.name)),
    topProducts,
  };
}

export type FirstStepKey = 'materials' | 'tools' | 'products' | 'activity';

export interface FirstStep {
  key: FirstStepKey;
  done: boolean;
  /** Se puede saltar (no todos los talleres usan herramientas que cuesten). */
  optional: boolean;
}

export interface FirstSteps {
  steps: FirstStep[];
  /** Se enseñan mientras falten materiales o productos: sin ellos la app no calcula nada (U12). */
  show: boolean;
}

/**
 * Primeros pasos con la app vacía: materiales, herramientas (si las hay), productos y, después,
 * compras, ventas y encargos. Cada paso se marca solo al tener algo apuntado.
 */
export function firstSteps(counts: { materials: number; tools: number; products: number; activity: number }): FirstSteps {
  const steps: FirstStep[] = [
    { key: 'materials', done: counts.materials > 0, optional: false },
    { key: 'tools', done: counts.tools > 0, optional: true },
    { key: 'products', done: counts.products > 0, optional: false },
    { key: 'activity', done: counts.activity > 0, optional: false },
  ];
  return { steps, show: counts.materials === 0 || counts.products === 0 };
}
