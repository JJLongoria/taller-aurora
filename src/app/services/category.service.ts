import { Injectable } from '@angular/core';
import { ICategory } from 'src/libs/types/category.interface';
import { BaseDataService } from './base-data.service';
import { DataStoreService } from './data-store.service';
import { NotificationService } from './notification.service';

@Injectable({
  providedIn: 'root'
})
export class CategoryService extends BaseDataService<ICategory> {

  constructor(store: DataStoreService, notificationService: NotificationService) {
    super(store, notificationService, { collection: 'categories', label: 'categorías' });
  }
}
