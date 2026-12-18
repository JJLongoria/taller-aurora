import { Injectable } from '@angular/core';
import { IClient } from 'src/libs/types/client.interface';
import { BaseDataService } from './base-data.service';
import { IpcService } from './ipc.service';
import { NotificationService } from './notification.service';

@Injectable({
  providedIn: 'root'
})
export class ClientService extends BaseDataService<IClient> {

  constructor(ipcService: IpcService, notificationService: NotificationService) {
    super(ipcService, notificationService, { channel: 'Clients', label: 'clientes' });
  }
}
