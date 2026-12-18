import { Injectable } from '@angular/core';
import { IpcService } from './ipc.service';
import { NotificationService } from './notification.service';

/**
 * Por qué cambia la cantidad de un material. El proceso principal lo apunta en los movimientos del almacén.
 * Sin motivo, un cambio de cantidad es un «ajuste» hecho a mano (y un material nuevo, un «alta»).
 */
export type StockReason = 'ajuste' | 'compra' | 'compra-borrada' | 'produccion' | 'encargo';

/** De qué registro viene un cambio (para los movimientos del almacén). */
export interface ChangeRef {
  collection: string;
  id: string;
  /** Texto para enseñar, por ejemplo «C-00000003». */
  label?: string;
}

export interface ChangeMeta {
  reason?: StockReason;
  ref?: ChangeRef;
}

/** Lo que el proceso principal guarda en una sola transacción (canal `saveChanges`). */
export interface ChangeSet extends ChangeMeta {
  collections: Record<string, { upsert: unknown[]; delete: string[] }>;
}

/** Una lista guardada (la implementa `BaseDataService`). */
export interface StoredCollection {
  readonly collection: string;
  readonly label: string;
  readonly loadFailed: boolean;
  /** Vuelve a leer la lista y deja los objetos que ya había con los valores guardados. */
  reloadInPlace(): Promise<void>;
}

/** Dentro de una transacción. */
export interface Transaction {
  /** Motivo de los cambios de stock de la transacción. Si se llama varias veces, vale el primero. */
  describe(meta: ChangeMeta): void;
}

class Batch implements Transaction {
  meta: ChangeMeta = {};
  private described = false;
  readonly changes = new Map<StoredCollection, { upsert: Map<string, object>; delete: Set<string> }>();
  readonly done: Promise<boolean>;
  resolve!: (saved: boolean) => void;

  constructor() {
    this.done = new Promise<boolean>((resolve) => this.resolve = resolve);
  }

  describe(meta: ChangeMeta): void {
    if (!this.described) {
      this.meta = meta;
      this.described = true;
    }
  }

  add(collection: StoredCollection, upserts: readonly { id: string }[], deletes: readonly string[]) {
    let changes = this.changes.get(collection);
    if (!changes) {
      changes = { upsert: new Map(), delete: new Set() };
      this.changes.set(collection, changes);
    }
    for (const id of deletes) {
      changes.upsert.delete(id);
      changes.delete.add(id);
    }
    for (const item of upserts) {
      changes.delete.delete(item.id);
      changes.upsert.set(item.id, item);
    }
  }
}

/**
 * Lee y guarda las listas en el proceso principal (base de datos SQLite).
 *
 * - Todo lo que cambie dentro de `transaction()` se guarda junto: o todo o nada.
 * - Los guardados van de uno en uno, en orden.
 * - Si un guardado falla, las listas en memoria vuelven a quedar como están guardadas (y se avisa),
 *   para no enseñar cambios que no existen ni guardar después otros que dependen de ellos.
 */
@Injectable({
  providedIn: 'root'
})
export class DataStoreService {

  private readonly collections = new Set<StoredCollection>();
  private batch: Batch | undefined;
  private queue: Promise<unknown> = Promise.resolve();
  /** Sube cada vez que las listas se vuelven a cargar tras un fallo: lo pendiente de antes ya no vale. */
  private generation = 0;

  constructor(
    private readonly ipcService: IpcService,
    private readonly notificationService: NotificationService,
  ) { }

  register(collection: StoredCollection): void {
    this.collections.add(collection);
  }

  load<T>(collection: string): Promise<T[]> {
    return this.ipcService.invoke<T[]>('loadCollection', collection);
  }

  /**
   * Ejecuta `work` (síncrono) y guarda en una sola transacción todo lo que cambie en las listas.
   * Una transacción dentro de otra forma parte de la de fuera.
   * @returns el resultado de `work` cuando se ha guardado, o `undefined` si no se ha guardado
   */
  transaction<R>(work: (tx: Transaction) => R): Promise<R | undefined> {
    const outer = this.batch;
    if (outer) {
      const result = work(outer);
      return outer.done.then((saved) => saved ? result : undefined);
    }
    const batch = new Batch();
    this.batch = batch;
    let result: R;
    try {
      result = work(batch);
    } catch (error) {
      // Algo ha fallado a mitad: lo que ya se cambió en memoria no se guarda y se vuelve a cargar.
      this.batch = undefined;
      batch.resolve(false);
      this.generation++;
      void this.enqueue(() => this.reloadAll());
      throw error;
    }
    this.batch = undefined;
    const saved = this.commit(batch);
    saved.then((ok) => batch.resolve(ok));
    return saved.then((ok) => ok ? result : undefined);
  }

  /**
   * Guarda estos registros (tal como están ahora) y borra estos ids.
   * Dentro de una transacción, se guardan con ella.
   */
  record(collection: StoredCollection, upserts: readonly { id: string }[], deletes: readonly string[] = []): Promise<boolean> {
    if (this.batch) {
      this.batch.add(collection, upserts, deletes);
      return this.batch.done;
    }
    const batch = new Batch();
    batch.add(collection, upserts, deletes);
    const saved = this.commit(batch);
    saved.then((ok) => batch.resolve(ok));
    return saved;
  }

  /** Espera a que terminen los guardados pendientes. */
  whenSaved(): Promise<void> {
    return this.queue.then(() => undefined);
  }

  private commit(batch: Batch): Promise<boolean> {
    if (batch.changes.size === 0) {
      return Promise.resolve(true);
    }
    const blocked = [...batch.changes.keys()].filter((collection) => collection.loadFailed);
    // Se copia ahora: lo que cambie en memoria después ya no forma parte de este guardado.
    const changeSet: ChangeSet = { ...batch.meta, collections: {} };
    for (const [collection, changes] of batch.changes) {
      changeSet.collections[collection.collection] = {
        upsert: [...changes.upsert.values()].map((item) => JSON.parse(JSON.stringify(item))),
        delete: [...changes.delete],
      };
    }
    const generation = this.generation;
    return this.enqueue(async () => {
      if (generation !== this.generation) {
        return false;
      }
      if (blocked.length > 0) {
        for (const collection of blocked) {
          this.notificationService.error({
            header: `No se ha guardado ningún cambio en ${collection.label}`,
            message: `Como no pude leer tus ${collection.label} al abrir la app, no guardo cambios para no borrar lo que hay. Restaura una copia en «Copias».`,
            persistent: true,
            link: { text: 'Ir a Copias', url: '/backups', useRouter: true },
          });
        }
        await this.discardUnsaved();
        return false;
      }
      try {
        await this.ipcService.invoke('saveChanges', changeSet);
        return true;
      } catch (error) {
        console.error(error);
        this.notificationService.error({
          header: 'No se han podido guardar los últimos cambios',
          message: 'He vuelto a dejar tus datos como estaban guardados. Prueba otra vez; si vuelve a pasar, cierra la app y ábrela de nuevo.',
          persistent: true,
        });
        await this.discardUnsaved();
        return false;
      }
    });
  }

  /** Los guardados se hacen de uno en uno, en el orden en que se piden. */
  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.catch(() => undefined);
    return result;
  }

  /** Lo que haya en memoria sin guardar se descarta: las listas vuelven a quedar como están guardadas. */
  private async discardUnsaved(): Promise<void> {
    this.generation++;
    await this.reloadAll();
  }

  private async reloadAll(): Promise<void> {
    await Promise.all([...this.collections].map((collection) => collection.reloadInPlace().catch((error) => console.error(error))));
  }
}
