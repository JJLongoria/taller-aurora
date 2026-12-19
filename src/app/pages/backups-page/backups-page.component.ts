import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { BackupInfo, BackupService, BACKUP_REASON_LABELS, DataInfo } from 'src/app/services/backup.service';
import { NotificationService } from 'src/app/services/notification.service';

@Component({
    selector: 'app-backups-page',
    templateUrl: './backups-page.component.html',
    styleUrls: ['./backups-page.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class BackupsPageComponent implements OnInit {

  info?: DataInfo;
  backups: BackupInfo[] = [];
  loading = true;
  working = false;
  readonly reasonLabels = BACKUP_REASON_LABELS;

  constructor(
    private readonly backupService: BackupService,
    private readonly notificationService: NotificationService,
  ) { }

  ngOnInit(): void {
    this.refresh();
  }

  async refresh() {
    this.loading = true;
    try {
      [this.info, this.backups] = await Promise.all([this.backupService.getDataInfo(), this.backupService.list()]);
    } catch (error) {
      this.showError('No he podido leer la lista de copias', error);
    }
    this.loading = false;
  }

  formatDate(iso: string): string {
    return new Date(iso).toLocaleString('es-ES', { dateStyle: 'full', timeStyle: 'short' });
  }

  async createBackup() {
    await this.run(async () => {
      const backup = await this.backupService.create();
      if (backup) {
        this.notificationService.success({ header: 'Copia hecha', message: `Se ha guardado una copia del ${this.formatDate(backup.date)}.` });
      } else {
        this.notificationService.info({ header: 'Todavía no hay nada que copiar', message: 'Cuando guardes tu primer dato podrás hacer copias.' });
      }
      await this.refresh();
    }, 'No he podido hacer la copia');
  }

  async restore(backup: BackupInfo) {
    try {
      await this.notificationService.confirm({
        title: '¿Volver a como estaba todo entonces?',
        message: `Tus datos volverán a como estaban el ${this.formatDate(backup.date)}. `
          + 'Lo que hayas cambiado después desaparecerá de la app, pero no se pierde: antes de restaurar guardo una copia de cómo está todo ahora.',
        danger: true,
        acceptLabel: 'Sí, restaurar esta copia',
        cancelLabel: 'Cancelar',
      });
    } catch {
      return; // Ha pulsado Cancelar
    }
    await this.run(async () => {
      await this.backupService.restore(backup.id);
      this.notificationService.success({ header: 'Copia restaurada', message: 'La app se va a recargar con esos datos.' });
    }, 'No he podido restaurar la copia');
  }

  async exportData() {
    await this.run(async () => {
      const folder = await this.backupService.exportData();
      if (folder) {
        this.notificationService.success({ header: 'Copia guardada', message: `Todo está copiado en «${folder}».`, delay: 10000 });
      }
    }, 'No he podido copiar los datos');
  }

  async importLegacyData() {
    if (this.info?.hasData) {
      try {
        await this.notificationService.confirm({
          title: '¿Traer los datos de la versión antigua?',
          message: 'Los datos que hay ahora en la app se sustituirán por los de la versión antigua. '
            + 'No se pierden: antes guardo una copia de cómo está todo ahora, y podrás volver a ella desde esta pantalla.',
          danger: true,
          acceptLabel: 'Sí, elegir la carpeta',
          cancelLabel: 'Cancelar',
        });
      } catch {
        return; // Ha pulsado Cancelar
      }
    }
    await this.run(async () => {
      const result = await this.backupService.importLegacyData();
      if (result.notFound) {
        this.notificationService.warning({
          header: 'En esa carpeta no hay datos de la app',
          message: `No he encontrado tus datos en «${result.folder}». Busca la carpeta donde estaba el programa antiguo, o la carpeta «data» que hay dentro.`,
          persistent: true,
        });
      } else if (result.report) {
        this.notificationService.success({ header: '¡Datos traídos!', message: 'La app se va a recargar con tus datos de la versión antigua.' });
      }
    }, 'No he podido traer los datos');
  }

  openDataFolder() {
    this.backupService.openDataFolder();
  }

  private async run(action: () => Promise<void>, errorHeader: string) {
    this.working = true;
    try {
      await action();
    } catch (error) {
      this.showError(errorHeader, error);
    }
    this.working = false;
  }

  private showError(header: string, error: unknown) {
    console.error(error);
    const message = error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(error);
    this.notificationService.error({ header, message, persistent: true });
  }
}
