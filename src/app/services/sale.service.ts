import { Injectable } from '@angular/core';
import { ISale } from 'src/libs/types/sale.interface';
import { BaseDataService } from './base-data.service';
import { DataStoreService } from './data-store.service';
import { NotificationService } from './notification.service';

@Injectable({
  providedIn: 'root'
})
export class SaleService extends BaseDataService<ISale> {

  constructor(store: DataStoreService, notificationService: NotificationService) {
    super(store, notificationService, { collection: 'sales', label: 'ventas', numberPrefix: 'V' });
  }
}
