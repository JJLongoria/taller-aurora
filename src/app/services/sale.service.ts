import { Injectable } from '@angular/core';
import { ISale } from 'src/libs/types/sale.interface';
import { BaseDataService } from './base-data.service';
import { IpcService } from './ipc.service';
import { NotificationService } from './notification.service';

@Injectable({
  providedIn: 'root'
})
export class SaleService extends BaseDataService<ISale> {

  constructor(ipcService: IpcService, notificationService: NotificationService) {
    super(ipcService, notificationService, { channel: 'Sales', label: 'ventas', numberPrefix: 'V' });
  }
}
