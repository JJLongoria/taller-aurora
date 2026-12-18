import { PartialBy } from "./partial";

export interface IOrderProduct {
    productId: string;
    productVariantId: string;
    quantity: number;
}

export interface IOrder {
    id: string;
    name: string;
    number: number;
    client: string;
    description: string;
    products: IOrderProduct[];
    price: number;
    costPrice: number;
    estimatedCostPrice: number;
    paid: boolean;
    paidment: number;
    estimatedProfit: number;
    profit: number;
    deliveryDate?: Date;
    estimatedDeliveryDate: Date;
    /** Al entregarlo se descontaron del almacén los materiales de sus piezas (para no hacerlo dos veces). */
    productionRegistered?: boolean;
}

export type IOrderInput = PartialBy<IOrder, 'id' | 'description' | 'name' | 'number'>;