import { Component, NgZone, OnDestroy, OnInit } from '@angular/core';
import { IpcService } from 'src/app/services/ipc.service';

@Component({
  selector: 'app-title-bar',
  templateUrl: './title-bar.component.html',
  styleUrls: ['./title-bar.component.css']
})
export class TitleBarComponent implements OnInit, OnDestroy {

  maximized = false;
  title = 'El Taller de Aurora - Gestión e Inventario';

  private readonly onMaximizedChange = (_event: unknown, maximized: boolean) => {
    this.zone.run(() => this.maximized = maximized);
  };

  constructor(private ipcService: IpcService, private zone: NgZone) { }

  ngOnInit(): void {
    // La ventana avisa cuando se maximiza o se restaura (botones, doble clic en la barra o atajos de Windows).
    this.ipcService.on('window-maximized', this.onMaximizedChange);
    Promise.resolve(this.ipcService.invoke('isMaximized')).then((maximized) => {
      this.maximized = !!maximized;
    });
  }

  ngOnDestroy(): void {
    this.ipcService.removeListener('window-maximized', this.onMaximizedChange);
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
