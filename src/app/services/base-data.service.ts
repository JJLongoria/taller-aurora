import { EventEmitter } from '@angular/core';
import { Service } from 'src/libs/core/service';
import { CoreUtils } from 'src/libs/utils/core.utils';
import { StrUtils } from 'src/libs/utils/str.utils';
import { DataStoreService, StoredCollection } from './data-store.service';
import { NotificationService } from './notification.service';

export interface DataServiceOptions {
  /** Nombre de la lista en la base de datos (`materials`, `sales`...). */
  collection: string;
  /** Nombre en plural para los mensajes («materiales», «ventas»...). */
  label: string;
  /** Si se indica, cada registro nuevo recibe un número correlativo y un nombre con este prefijo (p. ej. «V» → «V-00000001»). */
  numberPrefix?: string;
}

/**
 * Base común de los servicios de datos. Mantiene la lista en memoria y guarda cada registro que cambia.
 *
 * Los cambios se hacen **sobre los mismos objetos y la misma lista** que tienen abiertas las pantallas.
 * Si la lista no se pudo leer al arrancar, no se guarda nunca (para no sobrescribir datos que siguen guardados).
 */
export abstract class BaseDataService<T extends { id: string }> implements Service<T>, StoredCollection {

  onLoad: EventEmitter<any> = new EventEmitter();
  data: T[] = [];
  dataLoaded = false;
  /** true si la lista está guardada pero no se pudo leer. */
  loadFailed = false;

  get isDataLoaded(): boolean {
    return this.dataLoaded;
  }

  get collection(): string {
    return this.options.collection;
  }

  get label(): string {
    return this.options.label;
  }

  constructor(
    protected readonly store: DataStoreService,
    protected readonly notificationService: NotificationService,
    protected readonly options: DataServiceOptions,
  ) {
    store.register(this);
    this.load();
  }

  load(): void {
    this.store.load<T>(this.collection).then((result) => {
      this.data = Array.isArray(result) ? result : [];
      this.loadFailed = false;
    }).catch((error) => {
      this.data = [];
      this.loadFailed = true;
      console.error(error);
      this.notifyUnreadable();
    }).finally(() => {
      this.dataLoaded = true;
      this.onLoad.emit();
    });
  }

  async reloadInPlace(): Promise<void> {
    let items: T[];
    try {
      const result = await this.store.load<T>(this.collection);
      items = Array.isArray(result) ? result : [];
      this.loadFailed = false;
    } catch (error) {
      console.error(error);
      items = [];
      this.loadFailed = true;
    }
    // Los objetos que ya había se rellenan con lo guardado, para que las pantallas abiertas lo vean.
    const current = new Map(this.data.map((item) => [item.id, item]));
    const next = items.map((item) => {
      const existing = current.get(item.id);
      if (!existing) {
        return item;
      }
      for (const key of Object.keys(existing)) {
        delete (existing as any)[key];
      }
      return Object.assign(existing, item);
    });
    this.data.splice(0, this.data.length, ...next);
  }

  private notifyUnreadable() {
    this.notificationService.error({
      header: `No he podido leer tus ${this.label}`,
      message: `Los datos de ${this.label} parecen dañados. Para no perder nada, no se guardará ningún cambio en ${this.label}. `
        + 'Ve a «Copias» y restaura la copia de seguridad más reciente.',
      persistent: true,
      link: { text: 'Ir a Copias', url: '/backups', useRouter: true },
    });
  }

  getAll(): T[] {
    return this.data;
  }

  /**
   * Devuelve los elementos que cumplen todas las condiciones.
   * Los textos se comparan con «contiene», sin distinguir mayúsculas; el resto de valores, por igualdad.
   */
  find(query: { [key: string]: any }): T[] {
    const entries = Object.entries(query);
    return this.data.filter((element) => entries.every(([key, queryVal]) => {
      const value = (element as any)[key];
      if (typeof value === 'string' && typeof queryVal === 'string') {
        return StrUtils.containsIgnoreCase(value, queryVal);
      }
      // «false» es «no marcado»: los datos de la versión antigua no siempre guardan la casilla.
      if (queryVal === false) {
        return !value;
      }
      return value == queryVal;
    }));
  }

  findById(id: string): T {
    return this.data.find((element) => element.id === id) as T;
  }

  create(data: T[]): T[] {
    data.forEach((element) => {
      // De uno en uno: así cada registro numerado recibe el siguiente número.
      this.prepareNew(element);
      this.data.push(element);
    });
    this.persist(data);
    return data;
  }

  createOne(data: T): T {
    this.prepareNew(data);
    this.data.push(data);
    this.persist([data]);
    return data;
  }

  update(data: T[]): T[] {
    data.forEach((element) => this.replace(element.id, element));
    this.persist(data);
    return data;
  }

  updateById(id: string, data: T): T {
    this.replace(id, data);
    this.persist([data]);
    return data;
  }

  delete(data: T[]): T[] {
    const ids = data.map((element) => element.id);
    for (const id of ids) {
      const index = this.data.findIndex((element) => element.id === id);
      if (index >= 0) {
        this.data.splice(index, 1);
      }
    }
    this.persist([], ids);
    return data;
  }

  deleteById(id: string): T {
    const index = this.data.findIndex((element) => element.id === id);
    if (index < 0) {
      return undefined as unknown as T;
    }
    const [element] = this.data.splice(index, 1);
    this.persist([], [id]);
    return element;
  }

  /** Añade un registro nuevo. Dice si se ha guardado (si no, ya se ha avisado y se ha vuelto a cargar la lista). */
  addOne(data: T): Promise<boolean> {
    this.prepareNew(data);
    this.data.push(data);
    return this.persist([data]);
  }

  /** Guarda los cambios de un registro. Dice si se ha guardado. */
  saveOne(data: T): Promise<boolean> {
    this.replace(data.id, data);
    return this.persist([data]);
  }

  /** Elimina un registro. Dice si se ha guardado; si el id no existe, no hace nada y dice que no. */
  removeById(id: string): Promise<boolean> {
    const index = this.data.findIndex((element) => element.id === id);
    if (index < 0) {
      return Promise.resolve(false);
    }
    this.data.splice(index, 1);
    return this.persist([], [id]);
  }

  /** Guarda estos registros tal como están ahora (tras cambiarlos directamente en sus objetos). */
  saveItems(items: readonly T[]): Promise<boolean> {
    return this.persist(items);
  }

  protected persist(upserts: readonly T[], deletes: readonly string[] = []): Promise<boolean> {
    return this.store.record(this, upserts, deletes);
  }

  private replace(id: string, data: T) {
    if (data.id !== id) {
      data.id = id;
    }
    const index = this.data.findIndex((element) => element.id === id);
    if (index < 0) {
      console.warn(`No existe ${this.label} con id ${id}; se añade.`);
      this.data.push(data);
    } else {
      this.data[index] = data;
    }
  }

  private prepareNew(element: T) {
    element.id = CoreUtils.createUUID();
    if (this.options.numberPrefix) {
      const numbered = element as T & { number: number; name: string };
      const max = this.data.reduce((acc, item) => Math.max(acc, numberOf(item as any)), 0);
      numbered.number = max + 1;
      numbered.name = StrUtils.formatTemplate(numbered.number, `${this.options.numberPrefix}-{00000000}`);
    }
  }
}

/** Número de un registro numerado. Los registros antiguos sin `number` lo llevan en el nombre («E-00000001»). */
function numberOf(item: { number?: unknown; name?: unknown }): number {
  const number = Number(item.number);
  if (number > 0) {
    return number;
  }
  const match = typeof item.name === 'string' ? /(\d+)\s*$/.exec(item.name) : null;
  return match ? Number(match[1]) : 0;
}
