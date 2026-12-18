import { Injectable } from '@angular/core';
import { ITool } from 'src/libs/types/tool.interface';
import { BaseDataService } from './base-data.service';
import { IpcService } from './ipc.service';
import { NotificationService } from './notification.service';

@Injectable({
  providedIn: 'root'
})
export class ToolService extends BaseDataService<ITool> {

  constructor(ipcService: IpcService, notificationService: NotificationService) {
    super(ipcService, notificationService, { channel: 'Tools', label: 'herramientas' });
  }
}
