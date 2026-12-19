import { Injectable } from '@angular/core';
import { IpcService } from './ipc.service';
import { NotificationService } from './notification.service';

export type BackupReason = 'auto' | 'manual' | 'antes-de-restaurar' | 'antes-de-importar' | 'antes-de-actualizar';

export interface BackupInfo {
  id: string;
  /** Fecha ISO de la copia. */
  date: string;
  reason: BackupReason;
  files: string[];
}

export interface MigrationReport {
  /** `legacy`: la carpeta `data` de la versión antigua. `json`: los ficheros de la versión anterior, pasados a la base de datos. */
  kind: 'legacy' | 'json';
  from: string;
  collections: string[];
  images: number;
  skipped: string[];
}

/** Actualizaciones automáticas (solo con la app instalada; ver electron/updates.js). */
export interface UpdateStatus {
  state: 'idle' | 'downloading' | 'downloaded';
  /** La versión nueva, si se está descargando o ya está lista para instalarse al cerrar. */
  version?: string;
}

export interface DataInfo {
  /** Versión de la app (la de package.json). */
  version: string;
  /** Sin valor si la app no busca actualizaciones (en desarrollo y en las pruebas). */
  update?: UpdateStatus;
  /** true si ya hay algún dato guardado. */
  hasData: boolean;
  root: string;
  dataDir: string;
  backupsDir: string;
  migration?: MigrationReport;
  autoBackup?: BackupInfo;
  errors: string[];
  /** Si en esta sesión se ha quitado la versión antigua: dónde se guarda la copia de sus datos. */
  oldAppCopies?: string;
}

export const BACKUP_REASON_LABELS: Record<BackupReason, string> = {
  'auto': 'Automática, al abrir la app',
  'manual': 'Hecha por ti',
  'antes-de-restaurar': 'Guardada antes de restaurar otra copia',
  'antes-de-importar': 'Guardada antes de traer los datos de la versión antigua',
  'antes-de-actualizar': 'Guardada antes de instalar una versión nueva de la app',
};

export interface ImportResult {
  canceled?: boolean;
  /** La carpeta elegida no tiene datos de la app. */
  notFound?: boolean;
  folder?: string;
  report?: MigrationReport;
}

/** Carpeta de datos y copias de seguridad (todo se hace en el proceso principal). */
@Injectable({
  providedIn: 'root'
})
export class BackupService {

  constructor(
    private readonly ipcService: IpcService,
    private readonly notificationService: NotificationService,
  ) { }

  getDataInfo(): Promise<DataInfo | undefined> {
    return this.ipcService.invoke('getDataInfo') as Promise<DataInfo | undefined>;
  }

  async list(): Promise<BackupInfo[]> {
    return (await this.ipcService.invoke('listBackups') as BackupInfo[] | undefined) || [];
  }

  create(): Promise<BackupInfo | undefined> {
    return this.ipcService.invoke('createBackup') as Promise<BackupInfo | undefined>;
  }

  /** Restaura la copia y recarga la ventana. */
  restore(id: string): Promise<unknown> {
    return this.ipcService.invoke('restoreBackup', id);
  }

  /** Pide una carpeta (p. ej. un pendrive) y copia ahí todos los datos con las fotos. Devuelve la carpeta creada. */
  exportData(): Promise<string | undefined> {
    return this.ipcService.invoke('exportData') as Promise<string | undefined>;
  }

  /** Pide la carpeta de la versión antigua y trae sus datos, sustituyendo los actuales (antes hace una copia). Recarga la app. */
  importLegacyData(): Promise<ImportResult> {
    return this.ipcService.invoke('importLegacyData') as Promise<ImportResult>;
  }

  openDataFolder(): Promise<unknown> {
    return this.ipcService.invoke('openDataFolder');
  }

  /** Avisa de lo que ha pasado al arrancar: migración de datos antiguos y errores. */
  async announceStartup(): Promise<void> {
    let info: DataInfo | undefined;
    try {
      info = await this.getDataInfo();
    } catch (error) {
      console.error(error);
      return;
    }
    if (!info) {
      return;
    }
    for (const error of info.errors) {
      this.notificationService.error({ header: 'Algo ha fallado al abrir la app', message: error, persistent: true });
    }
    if (info.migration?.skipped.length) {
      this.notificationService.error({
        header: 'Algunos datos antiguos estaban dañados',
        message: `No he podido leer: ${info.migration.skipped.join(', ')}. Los he guardado tal cual para no perderlos.`,
        persistent: true,
      });
    }
    // Pasar los ficheros de la versión anterior a la base de datos no cambia nada para ella: no hace falta avisar.
    if (info.migration?.kind === 'legacy') {
      await this.notificationService.alert({
        title: '¡Tus datos ahora están en un sitio fijo!',
        message: `He traído tus datos desde «${info.migration.from}» a «${info.dataDir}». `
          + 'A partir de ahora se guardan siempre ahí, y cada vez que abras la app se hace una copia de seguridad.',
        danger: false,
        acceptLabel: 'Entendido',
      })?.catch(() => undefined);
    }
  }
}
