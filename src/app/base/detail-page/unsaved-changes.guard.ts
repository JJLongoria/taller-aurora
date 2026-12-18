import { Injectable } from '@angular/core';
import { CanDeactivate } from '@angular/router';

/** Una pantalla que puede tener cambios sin guardar: las fichas (`DetailPage`) y los ajustes. */
export interface LeavablePage {
  canLeave(): Promise<boolean> | boolean;
}

/** Al salir de una ficha con el menú (o de cualquier otra forma), pregunta si hay cambios sin guardar. */
@Injectable({ providedIn: 'root' })
export class UnsavedChangesGuard implements CanDeactivate<LeavablePage> {
  canDeactivate(page: LeavablePage): Promise<boolean> | boolean {
    return page?.canLeave ? page.canLeave() : true;
  }
}
