import { Injectable } from '@angular/core';

/** Lo que `preload.js` expone en la ventana. */
export interface TallerBridge {
  invoke(channel: string, ...args: unknown[]): Promise<unknown>;
  /** Escucha un aviso del proceso principal. Devuelve una función para dejar de escuchar. */
  on(event: string, listener: (...args: any[]) => void): () => void;
}

declare global {
  interface Window {
    taller?: TallerBridge;
  }
}

/**
 * Comunicación con el proceso principal de Electron.
 *
 * Fuera de Electron (`ng serve`) no hay puente: `invoke` devuelve `undefined` y los servicios no cargan datos.
 */
@Injectable({
  providedIn: 'root'
})
export class IpcService {

  private readonly bridge: TallerBridge | undefined = window.taller;

  constructor() {
    if (!this.bridge) {
      console.warn('Sin Electron: no se pueden leer ni guardar datos.');
    }
  }

  invoke<T = any>(channel: string, ...args: unknown[]): Promise<T> {
    if (!this.bridge) {
      return Promise.resolve(undefined as unknown as T);
    }
    return this.bridge.invoke(channel, ...args) as Promise<T>;
  }

  /** Escucha un aviso del proceso principal. Devuelve una función para dejar de escuchar. */
  on(event: string, listener: (...args: any[]) => void): () => void {
    if (!this.bridge) {
      return () => undefined;
    }
    return this.bridge.on(event, listener);
  }
}
