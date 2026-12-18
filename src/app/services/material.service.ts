import { Injectable } from '@angular/core';
import { IMaterial } from 'src/libs/types/material.interface';
import { BaseDataService } from './base-data.service';
import { DataStoreService } from './data-store.service';
import { NotificationService } from './notification.service';

@Injectable({
  providedIn: 'root'
})
export class MaterialService extends BaseDataService<IMaterial> {

  constructor(store: DataStoreService, notificationService: NotificationService) {
    super(store, notificationService, { collection: 'materials', label: 'materiales' });
  }
}
