import { Injectable, NgZone } from '@angular/core';
import { IpcService } from './ipc.service';
import { NotificationService } from './notification.service';

/**
 * El proceso principal quita la versión antigua de la app cuando ya no hace falta (`electron/legacy-app.js`).
 * Aquí solo se avisa, para que no le extrañe que su icono ya no esté.
 */
@Injectable({
  providedIn: 'root'
})
export class LegacyAppService {

  private started = false;

  constructor(
    private readonly ipcService: IpcService,
    private readonly notificationService: NotificationService,
    private readonly zone: NgZone,
  ) { }

  /** Pregunta si se ha quitado (la respuesta llega cuando termina, unos segundos después de abrir). */
  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    this.ipcService.invoke<number | undefined>('legacyAppRemoved').then(
      (removed) => {
        if (removed) {
          this.zone.run(() => this.announce());
        }
      },
      (error) => console.error(error),
    );
  }

  private announce(): void {
    this.notificationService.info({
      header: 'He quitado la versión antigua de la app',
      message: 'Ya no hacía falta: todos tus datos están aquí. Por eso ya no verás su icono; a partir de ahora, '
        + 'abre siempre esta. Por si acaso, la he dejado en la Papelera.',
      persistent: true,
    });
  }
}
