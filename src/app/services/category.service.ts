import { Injectable } from '@angular/core';
import { ICategory } from 'src/libs/types/category.interface';
import { BaseDataService } from './base-data.service';
import { IpcService } from './ipc.service';
import { NotificationService } from './notification.service';

@Injectable({
  providedIn: 'root'
})
export class CategoryService extends BaseDataService<ICategory> {

  constructor(ipcService: IpcService, notificationService: NotificationService) {
    super(ipcService, notificationService, { channel: 'Categories', label: 'categorías' });
  }
}
