import { EventEmitter } from '@angular/core';
import { Service } from 'src/libs/core/service';
import { CoreUtils } from 'src/libs/utils/core.utils';
import { StrUtils } from 'src/libs/utils/str.utils';
import { IpcService } from './ipc.service';
import { NotificationService } from './notification.service';

export interface DataServiceOptions {
  /** Sufijo de los canales IPC: `load<channel>` / `save<channel>`. */
  channel: string;
  /** Nombre en plural para los mensajes («materiales», «ventas»...). */
  label: string;
  /** Si se indica, cada registro nuevo recibe un número correlativo y un nombre con este prefijo (p. ej. «V» → «V-00000001»). */
  numberPrefix?: string;
}

/**
 * Base común de los servicios de datos. Mantiene la lista en memoria y la guarda entera en cada cambio.
 *
 * Si la lista no se pudo leer al arrancar, no se guarda nunca (para no sobrescribir datos que siguen en disco).
 */
export abstract class BaseDataService<T extends { id: string }> implements Service<T> {

  onLoad: EventEmitter<any> = new EventEmitter();
  data: T[] = [];
  dataLoaded = false;
  /** true si la lista existe en disco pero no se pudo leer. */
  loadFailed = false;

  get isDataLoaded(): boolean {
    return this.dataLoaded;
  }

  constructor(
    protected readonly ipcService: IpcService,
    protected readonly notificationService: NotificationService,
    protected readonly options: DataServiceOptions,
  ) {
    this.load();
  }

  load(): void {
    this.ipcService.invoke(`load${this.options.channel}`).then((result) => {
      this.data = Array.isArray(result) ? result as T[] : [];
      this.loadFailed = false;
    }).catch((error) => {
      this.data = [];
      this.loadFailed = true;
      console.error(error);
      this.notificationService.error({
        header: `No he podido leer tus ${this.options.label}`,
        message: `El fichero de ${this.options.label} parece dañado. Para no perder nada, no se guardará ningún cambio en ${this.options.label}. `
          + 'Ve a «Copias» y restaura la copia de seguridad más reciente.',
        persistent: true,
        link: { text: 'Ir a Copias', url: '/backups', useRouter: true },
      });
    }).finally(() => {
      this.dataLoaded = true;
      this.onLoad.emit();
    });
  }

  save(): Promise<boolean> {
    if (this.loadFailed) {
      this.notificationService.error({
        header: `No se ha guardado ningún cambio en ${this.options.label}`,
        message: `Como no pude leer el fichero de ${this.options.label} al abrir la app, no guardo cambios para no borrar lo que hay. Restaura una copia en «Copias».`,
        persistent: true,
        link: { text: 'Ir a Copias', url: '/backups', useRouter: true },
      });
      return Promise.resolve(false);
    }
    return Promise.resolve(this.ipcService.invoke(`save${this.options.channel}`, this.data)).then(() => true).catch((error) => {
      console.error(error);
      this.notificationService.error({
        header: `No se han podido guardar los cambios en ${this.options.label}`,
        message: 'Prueba otra vez. Si vuelve a pasar, cierra la app y ábrela de nuevo: tus datos anteriores siguen a salvo.',
        persistent: true,
      });
      return false;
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
    this.save();
    return data;
  }

  createOne(data: T): T {
    this.prepareNew(data);
    this.data.push(data);
    this.save();
    return data;
  }

  update(data: T[]): T[] {
    data.forEach((element) => this.replace(element.id, element));
    this.save();
    return data;
  }

  updateById(id: string, data: T): T {
    this.replace(id, data);
    this.save();
    return data;
  }

  delete(data: T[]): T[] {
    const ids = new Set(data.map((element) => element.id));
    this.data = this.data.filter((element) => !ids.has(element.id));
    this.save();
    return data;
  }

  deleteById(id: string): T {
    const index = this.data.findIndex((element) => element.id === id);
    if (index < 0) {
      return undefined as unknown as T;
    }
    const [element] = this.data.splice(index, 1);
    this.save();
    return element;
  }

  private replace(id: string, data: T) {
    const index = this.data.findIndex((element) => element.id === id);
    if (index < 0) {
      console.warn(`No existe ${this.options.label} con id ${id}; se añade.`);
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
