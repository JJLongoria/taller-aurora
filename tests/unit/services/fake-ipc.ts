import { vi } from 'vitest';
import { DataStoreService } from 'src/app/services/data-store.service';

export type Db = Record<string, any[]>;

export interface FakeIpcOptions {
  /** Listas que no se pueden leer (como si estuvieran dañadas). */
  unreadable?: string[];
}

/**
 * IPC falso que hace de proceso principal: una «base de datos» en memoria por lista.
 * - `db`: lo guardado, para comprobarlo.
 * - `changeSets`: cada lote recibido por `saveChanges`, en orden.
 * - `failSaves`: si es true, `saveChanges` falla (como un disco lleno).
 */
export function fakeIpc(initial: Db = {}, { unreadable = [] }: FakeIpcOptions = {}) {
  const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
  const ipc = {
    db: clone(initial) as Db,
    changeSets: [] as any[],
    failSaves: false,
    invoke: vi.fn(async (channel: string, arg?: any): Promise<any> => {
      if (channel === 'loadCollection') {
        if (unreadable.includes(arg)) {
          throw new Error(`No se ha podido leer ${arg}.json`);
        }
        return clone(ipc.db[arg] ?? []);
      }
      if (channel === 'saveChanges') {
        if (ipc.failSaves) {
          throw new Error('disco lleno');
        }
        ipc.changeSets.push(clone(arg));
        for (const [collection, changes] of Object.entries<any>(arg.collections)) {
          if (unreadable.includes(collection)) {
            throw new Error(`No se guarda ${collection} porque no se pudo leer`);
          }
          const list = ipc.db[collection] ?? (ipc.db[collection] = []);
          for (const id of changes.delete) {
            const index = list.findIndex((item) => item.id === id);
            if (index >= 0) list.splice(index, 1);
          }
          for (const item of changes.upsert) {
            const index = list.findIndex((existing) => existing.id === item.id);
            if (index >= 0) list[index] = item; else list.push(item);
          }
        }
        return { upserted: 0, deleted: 0, movements: 0 };
      }
      throw new Error(`Canal no esperado en el test: ${channel}`);
    }),
  };
  return ipc;
}

export type FakeIpc = ReturnType<typeof fakeIpc>;

export function fakeNotifications() {
  return { error: vi.fn(), success: vi.fn(), info: vi.fn() };
}

export function dataStore(ipc: FakeIpc, notifications = fakeNotifications()) {
  return new DataStoreService(ipc as any, notifications as any);
}

/** Espera a que el servicio haya terminado de cargar. */
export async function loaded<S extends { isDataLoaded: boolean; onLoad: { subscribe(fn: () => void): unknown } }>(service: S): Promise<S> {
  if (!service.isDataLoaded) {
    await new Promise<void>((resolve) => service.onLoad.subscribe(() => resolve()));
  }
  return service;
}
