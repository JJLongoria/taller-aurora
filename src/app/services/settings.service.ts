import { Injectable } from '@angular/core';
import { normalizePricing, PricingSettings } from 'src/libs/domain/pricing';
import { ISettings } from 'src/libs/types/settings.interface';
import { BaseDataService } from './base-data.service';
import { DataStoreService } from './data-store.service';
import { NotificationService } from './notification.service';

export const SETTINGS_ID = 'ajustes';

@Injectable({
  providedIn: 'root'
})
export class SettingsService extends BaseDataService<ISettings> {

  constructor(store: DataStoreService, notificationService: NotificationService) {
    super(store, notificationService, { collection: 'settings', label: 'ajustes' });
  }

  private get current(): ISettings | undefined {
    return this.data.find((settings) => settings.id === SETTINGS_ID);
  }

  /** % de imprevistos y multiplicador del PVP. Si no se han cambiado nunca, los de por defecto (10 % y ×3). */
  get pricing(): PricingSettings {
    return normalizePricing(this.current?.pricing);
  }

  savePricing(pricing: PricingSettings): Promise<boolean> {
    const value = normalizePricing(pricing);
    let current = this.current;
    if (current) {
      current.pricing = value;
    } else {
      current = { id: SETTINGS_ID, pricing: value };
      this.data.push(current);
    }
    return this.saveItems([current]);
  }
}
