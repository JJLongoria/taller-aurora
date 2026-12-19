import { Injectable, NgZone } from '@angular/core';
import { IpcService } from './ipc.service';
import { NotificationService } from './notification.service';

/**
 * Las versiones nuevas se descargan y se instalan solas al cerrar la app (`electron/updates.js`).
 * Aquí solo se avisa cuando hay una lista, para que no le extrañe.
 */
@Injectable({
  providedIn: 'root'
})
export class UpdatesService {

  private started = false;

  constructor(
    private readonly ipcService: IpcService,
    private readonly notificationService: NotificationService,
    private readonly zone: NgZone,
  ) { }

  /** Empieza a escuchar los avisos del proceso principal. Lo llama la app al arrancar. */
  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    this.ipcService.on('update-ready', (version: string) => this.zone.run(() => this.announce(version)));
  }

  private announce(version: string): void {
    this.notificationService.info({
      header: 'Hay una versión nueva de la app',
      message: `Ya está descargada${version ? ` (la ${version})` : ''}. Se instalará sola cuando cierres la app: `
        + 'espera un momento antes de volver a abrirla. Tus datos no cambian.',
      delay: 20_000,
    });
  }
}
