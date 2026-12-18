import { Injectable } from '@angular/core';
import { IOrder } from 'src/libs/types/order.interface';
import { BaseDataService } from './base-data.service';
import { DataStoreService } from './data-store.service';
import { NotificationService } from './notification.service';

@Injectable({
  providedIn: 'root'
})
export class OrderService extends BaseDataService<IOrder> {

  constructor(store: DataStoreService, notificationService: NotificationService) {
    super(store, notificationService, { collection: 'orders', label: 'encargos', numberPrefix: 'E' });
  }
}
