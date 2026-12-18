import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, BaseRouteReuseStrategy } from '@angular/router';

/**
 * Por defecto Angular reutiliza la página si solo cambian los parámetros de la ruta: al ir de
 * «/material/view/A» a «/material/edit/B» seguía mostrando A, porque las fichas leen la ruta al
 * crearse. Con esto la página se crea de nuevo cada vez que cambia un parámetro.
 */
@Injectable()
export class FreshPageStrategy extends BaseRouteReuseStrategy {
  override shouldReuseRoute(future: ActivatedRouteSnapshot, current: ActivatedRouteSnapshot): boolean {
    return future.routeConfig === current.routeConfig && sameParams(future.params, current.params);
  }
}

function sameParams(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}
