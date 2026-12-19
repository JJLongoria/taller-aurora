import { Component, ChangeDetectionStrategy } from '@angular/core';
import { OperationsService } from './services/operations.service';
import { UpdatesService } from './services/updates.service';
import { LegacyAppService } from './services/legacy-app.service';

@Component({
    selector: 'app-root',
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class AppComponent {

  constructor(operationsService: OperationsService, updatesService: UpdatesService, legacyAppService: LegacyAppService) {
    // Cuadra las unidades vendidas con las ventas y encargos guardados (corrige datos de la versión antigua).
    operationsService.start();
    // Avisa cuando hay una versión nueva descargada (se instala sola al cerrar la app).
    updatesService.start();
    // Avisa si se ha quitado la versión antigua de la app (lo hace el proceso principal, si es seguro).
    legacyAppService.start();
  }

}
