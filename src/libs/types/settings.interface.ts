import { PricingSettings } from 'src/libs/domain/pricing';

/** Ajustes de la app. Se guarda un único registro en `settings.json`. */
export interface ISettings {
    id: string;
    pricing?: Partial<PricingSettings>;
}
