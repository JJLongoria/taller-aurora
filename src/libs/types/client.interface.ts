import { PartialBy } from "./partial";

export interface IClient {
    id: string;
    name: string;
    /** Cómo la conoce ella: «Carmen, la vecina», el nombre de su tienda... */
    alias: string;
    phone?: string;
    email?: string;
    address?: string;
    /** Lo que quiera recordar: gustos, alergias a metales, talla de anillo... */
    notes?: string;
}

export type IClientInput = PartialBy<IClient, 'id'>;
