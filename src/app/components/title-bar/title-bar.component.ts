import { Component, NgZone, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { IpcService } from 'src/app/services/ipc.service';

@Component({
    selector: 'app-title-bar',
    templateUrl: './title-bar.component.html',
    styleUrls: ['./title-bar.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class TitleBarComponent implements OnInit, OnDestroy {

  maximized = false;
  title = 'El Taller de Aurora - Gestión e Inventario';

  private stopListening: () => void = () => undefined;

  constructor(private ipcService: IpcService, private zone: NgZone) { }

  ngOnInit(): void {
    // La ventana avisa cuando se maximiza o se restaura (botones, doble clic en la barra o atajos de Windows).
    this.stopListening = this.ipcService.on('window-maximized', (maximized: boolean) => {
      this.zone.run(() => this.maximized = maximized);
    });
    this.ipcService.invoke<boolean>('isMaximized').then((maximized) => {
      this.maximized = !!maximized;
    });
  }

  ngOnDestroy(): void {
    this.stopListening();
  }

  minimize(event: Event): void {
    this.ipcService.invoke('minimize');
  }

  maximize(event: Event): void {
    this.ipcService.invoke('maximize');
  }

  restore(event: Event): void {
    this.ipcService.invoke('restore');
  }

  close(event: Event) {
    this.ipcService.invoke('close');
  }

}
