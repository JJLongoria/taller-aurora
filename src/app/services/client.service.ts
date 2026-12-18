import { Injectable } from '@angular/core';
import { IClient } from 'src/libs/types/client.interface';
import { BaseDataService } from './base-data.service';
import { DataStoreService } from './data-store.service';
import { NotificationService } from './notification.service';

@Injectable({
  providedIn: 'root'
})
export class ClientService extends BaseDataService<IClient> {

  constructor(store: DataStoreService, notificationService: NotificationService) {
    super(store, notificationService, { collection: 'clients', label: 'clientes' });
  }
}
