import { Injectable } from '@angular/core';
import { StockMovement } from 'src/libs/domain/stock-movements';
import { IpcService } from './ipc.service';

/** Movimientos del almacén: cada cambio en la cantidad de un material, con su motivo. */
@Injectable({
  providedIn: 'root'
})
export class StockMovementService {

  constructor(private readonly ipcService: IpcService) { }

  /** Del más reciente al más antiguo. */
  async forMaterial(materialId: string): Promise<StockMovement[]> {
    return (await this.ipcService.invoke<StockMovement[] | undefined>('stockMovements', materialId)) ?? [];
  }
}
