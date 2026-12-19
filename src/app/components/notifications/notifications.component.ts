import { AfterViewInit, Component, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { BackupService } from 'src/app/services/backup.service';
import { NotificationService } from 'src/app/services/notification.service';
import { NotificationModalComponent } from '../notification-modal/notification-modal.component';

@Component({
    selector: 'app-notifications',
    templateUrl: './notifications.component.html',
    styleUrls: ['./notifications.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class NotificationsComponent implements AfterViewInit {

  @ViewChild('notificationModal') notificationModal?: NotificationModalComponent;

  constructor(
    private readonly notificationService: NotificationService,
    private readonly backupService: BackupService,
  ) { }

  ngAfterViewInit(): void {
    this.notificationService.setModal(this.notificationModal);
    // Fuera del ciclo de detección de cambios actual: el aviso abre una ventana modal.
    setTimeout(() => this.backupService.announceStartup());
  }

}
