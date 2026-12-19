import { PartialBy } from "./partial";

/** Una persona o una tienda (o empresa) que le compra. */
export type ClientKind = 'person' | 'shop';

/** Cómo la conoció la clienta. Las etiquetas están en `CLIENT_SOURCES` (src/libs/domain/clients.ts). */
export type ClientSource = 'instagram' | 'facebook' | 'fair' | 'shop' | 'word-of-mouth' | 'internet' | 'family' | 'other';

/** Día y mes, sin año: lo que hace falta para felicitarla. */
export interface IBirthday {
    day: number;
    /** 1 = enero. */
    month: number;
}

/**
 * Todo es opcional salvo el nombre: los clientes de versiones anteriores solo tienen
 * nombre, alias, teléfono, email, dirección y notas.
 */
export interface IClient {
    id: string;
    name: string;
    /** Cómo la conoce ella: «Carmen, la vecina», el nombre de su tienda... */
    alias: string;
    /** Sin dato, particular. */
    kind?: ClientKind;
    /** NIF o CIF, en mayúsculas y sin espacios ni guiones, por si le pide factura. */
    taxId?: string;
    phone?: string;
    /** El fijo de la tienda, el de casa... */
    otherPhone?: string;
    email?: string;
    /** Solo el usuario, sin «@». */
    instagram?: string;
    /** Calle, número y piso. Antes era toda la dirección en una línea, y así sigue en los clientes antiguos. */
    address?: string;
    postalCode?: string;
    city?: string;
    province?: string;
    birthday?: IBirthday;
    source?: ClientSource;
    /** Las medidas son texto libre («14», «16 cm»): solo son para tenerlas a mano. */
    ringSize?: string;
    wristSize?: string;
    necklaceLength?: string;
    /** Lo que quiera recordar: gustos, alergias a metales... */
    notes?: string;
}

export type IClientInput = PartialBy<IClient, 'id'>;
