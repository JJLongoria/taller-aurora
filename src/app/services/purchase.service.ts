import { Injectable } from '@angular/core';
import { IPurchase } from 'src/libs/types/purchase.interface';
import { BaseDataService } from './base-data.service';
import { IpcService } from './ipc.service';
import { NotificationService } from './notification.service';

@Injectable({
  providedIn: 'root'
})
export class PurchaseService extends BaseDataService<IPurchase> {

  constructor(ipcService: IpcService, notificationService: NotificationService) {
    super(ipcService, notificationService, { channel: 'Purchases', label: 'compras', numberPrefix: 'C' });
  }
}
