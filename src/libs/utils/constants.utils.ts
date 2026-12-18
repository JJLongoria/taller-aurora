import { SelectItem } from "src/app/inputs/select-input/select-input.component";
import { SCALES as DOMAIN_SCALES } from "src/libs/domain/units";

export const MATERIAL_PRICE_CALCULATION: any = {
    g: {
        label: '€/Gramo',
        plural: 'Gramos',
        singular: 'Gramo',
    },
    l: {
        label: '€/Litro',
        plural: 'Litros',
        singular: 'Litro',
    },
    u: {
        label: '€/Unidad',
        plural: 'Unidades',
        singular: 'Unidad',
    },
    m: {
        label: '€/Metro',
        plural: 'Metros',
        singular: 'Metro',
    },
    m2: {
        label: '€/Metro cuadrado',
        plural: 'Metros cuadrados',
        singular: 'Metro cuadrado',
    },
};

export const PURCHASE_PRICE_CALCULATION: any = {
    g: {
        label: 'Gramos',
        value: 'g',
        material: '€/Gramo',
        materialValue: 'g',
    },
    'g/u': {
        label: 'Gramos/Unidad',
        value: 'g/u',
        material: '€/Gramo',
        materialValue: 'g',
    },
    l: {
        label: 'Litros',
        value: 'l',
        material: '€/Litro',
        materialValue: 'l',
    },
    'l/u': {
        label: 'Litros/Unidad',
        value: 'l/u',
        material: '€/Litro',
        materialValue: 'l',
    },
    u: {
        label: 'Unidades',
        value: 'u',
        material: '€/Unidad',
        materialValue: 'u',
    },
    m: {
        label: 'Metros',
        value: 'm',
        material: '€/Metro',
        materialValue: 'm',
    },
    'm/u': {
        label: 'Metros/Unidad',
        value: 'm/u',
        material: '€/Metro',
        materialValue: 'm',
    },
    m2: {
        label: 'Metro cuadrado',
        value: 'm2',
        material: '€/Metro cuadrado',
        materialValue: 'm2',
    },
    'm2/u': {
        label: 'Metros cuadrados/Unidad',
        value: 'm2/u',
        material: '€/Metro cuadrado',
        materialValue: 'm2',
    },
}

/** Escalas de cada unidad (kg, ml, cm...). Viven en el núcleo de dominio; aquí se reexportan para las pantallas. */
export const SCALES: any = DOMAIN_SCALES;

export const getPurchasePriceCalculation = (): SelectItem[] => {
    return Object.keys(PURCHASE_PRICE_CALCULATION).map(option => ({
        label: PURCHASE_PRICE_CALCULATION[option].label,
        value: PURCHASE_PRICE_CALCULATION[option].value,
    }));
}

export const getMaterialPriceCalculation = (): SelectItem[] => {
    return Object.keys(MATERIAL_PRICE_CALCULATION).map(option => ({
        label: MATERIAL_PRICE_CALCULATION[option].label,
        value: option,
    }));
}