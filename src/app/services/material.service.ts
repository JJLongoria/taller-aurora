import { Injectable } from '@angular/core';
import { IMaterial } from 'src/libs/types/material.interface';
import { BaseDataService } from './base-data.service';
import { IpcService } from './ipc.service';
import { NotificationService } from './notification.service';

@Injectable({
  providedIn: 'root'
})
export class MaterialService extends BaseDataService<IMaterial> {

  constructor(ipcService: IpcService, notificationService: NotificationService) {
    super(ipcService, notificationService, { channel: 'Materials', label: 'materiales' });
  }
}
