import { Injectable } from '@angular/core';
import { IPurchase } from 'src/libs/types/purchase.interface';
import { BaseDataService } from './base-data.service';
import { DataStoreService } from './data-store.service';
import { NotificationService } from './notification.service';

@Injectable({
  providedIn: 'root'
})
export class PurchaseService extends BaseDataService<IPurchase> {

  constructor(store: DataStoreService, notificationService: NotificationService) {
    super(store, notificationService, { collection: 'purchases', label: 'compras', numberPrefix: 'C' });
  }
}
