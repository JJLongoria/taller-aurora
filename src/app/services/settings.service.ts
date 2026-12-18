import { Injectable } from '@angular/core';
import { normalizePricing, PricingSettings } from 'src/libs/domain/pricing';
import { ISettings } from 'src/libs/types/settings.interface';
import { BaseDataService } from './base-data.service';
import { IpcService } from './ipc.service';
import { NotificationService } from './notification.service';

export const SETTINGS_ID = 'ajustes';

@Injectable({
  providedIn: 'root'
})
export class SettingsService extends BaseDataService<ISettings> {

  constructor(ipcService: IpcService, notificationService: NotificationService) {
    super(ipcService, notificationService, { channel: 'Settings', label: 'ajustes' });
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
    const current = this.current;
    if (current) {
      current.pricing = value;
    } else {
      this.data.push({ id: SETTINGS_ID, pricing: value });
    }
    return this.save();
  }
}
