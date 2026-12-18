import { Injectable } from '@angular/core';
import { ITool } from 'src/libs/types/tool.interface';
import { BaseDataService } from './base-data.service';
import { DataStoreService } from './data-store.service';
import { NotificationService } from './notification.service';

@Injectable({
  providedIn: 'root'
})
export class ToolService extends BaseDataService<ITool> {

  constructor(store: DataStoreService, notificationService: NotificationService) {
    super(store, notificationService, { collection: 'tools', label: 'herramientas' });
  }
}
