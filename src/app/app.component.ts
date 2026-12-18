import { Component } from '@angular/core';
import { OperationsService } from './services/operations.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css']
})
export class AppComponent {

  title = 'Epoxy';
  menuElement = 'home';

  constructor(operationsService: OperationsService) {
    // Cuadra las unidades vendidas con las ventas y encargos guardados (corrige datos de la versión antigua).
    operationsService.start();
  }

}
