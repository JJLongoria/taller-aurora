import { Injectable } from '@angular/core';
import { IOrder } from 'src/libs/types/order.interface';
import { BaseDataService } from './base-data.service';
import { IpcService } from './ipc.service';
import { NotificationService } from './notification.service';

@Injectable({
  providedIn: 'root'
})
export class OrderService extends BaseDataService<IOrder> {

  constructor(ipcService: IpcService, notificationService: NotificationService) {
    super(ipcService, notificationService, { channel: 'Orders', label: 'encargos', numberPrefix: 'E' });
  }
}
