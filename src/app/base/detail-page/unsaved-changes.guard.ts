import { CanDeactivateFn } from '@angular/router';

/** Una pantalla que puede tener cambios sin guardar: las fichas (`DetailPage`) y los ajustes. */
export interface LeavablePage {
  canLeave(): Promise<boolean> | boolean;
}

/** Al salir de una ficha con el menú (o de cualquier otra forma), pregunta si hay cambios sin guardar. */
export const unsavedChangesGuard: CanDeactivateFn<LeavablePage> = (page) =>
  page?.canLeave ? page.canLeave() : true;
