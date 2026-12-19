import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ColumnDefinition } from 'src/app/components/datatable/datatable.component';
import { ClientService } from 'src/app/services/client.service';
import { NotificationService } from 'src/app/services/notification.service';
import { OrderService } from 'src/app/services/order.service';
import { clientSearchText, formatNumber, isPendingOrder } from 'src/libs/domain';
import { IClient } from 'src/libs/types/client.interface';

@Component({
    selector: 'app-clients-page',
    templateUrl: './clients-page.component.html',
    styleUrls: ['./clients-page.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ClientsPageComponent implements OnInit, OnDestroy {

  clients: IClient[] = [];
  readonly columns: ColumnDefinition[] = [
    {
      name: 'name',
      label: 'Nombre',
      link: { href: '/client/view/:id', params: { id: 'id' } },
      subtitle: (row: IClient) => row.alias,
      badge: (row: IClient) => row.kind === 'shop' ? { text: 'Tienda', variant: 'secondary' } : undefined,
    },
    {
      name: 'phone',
      label: 'Teléfono',
      subtitle: (row: IClient) => row.email,
    },
    {
      name: 'city',
      label: 'Población',
      subtitle: (row: IClient) => row.province,
    },
    {
      name: 'orders',
      label: 'Encargos',
      transform: (row: IClient) => formatNumber(this.ordersOf(row).length, 0),
      badge: (row: IClient) => {
        const pending = this.ordersOf(row).filter(isPendingOrder).length;
        return pending > 0 ? { text: pending === 1 ? '1 pendiente' : `${pending} pendientes`, variant: 'info' } : undefined;
      },
    },
  ];
  /** Se busca también por los teléfonos (escritos con o sin espacios), email, Instagram, población y NIF (U25). */
  readonly searchText = clientSearchText;
  private readonly subscriptions = new Subscription();

  constructor(
    public readonly clientService: ClientService,
    private readonly orderService: OrderService,
    private readonly notificationService: NotificationService,
    private readonly router: Router
  ) { }

  ngOnInit(): void {
    this.loadClients();
    this.subscriptions.add(this.clientService.onLoad.subscribe(() => this.loadClients()));
    this.subscriptions.add(this.orderService.onLoad.subscribe(() => this.loadClients()));
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  loadClients() {
    this.clients = [...this.clientService.getAll()];
  }

  view(client: IClient) {
    this.router.navigate(['/client/view', client.id]);
  }

  edit(client: IClient) {
    this.router.navigate(['/client/edit', client.id]);
  }

  async delete(client: IClient) {
    try {
      await this.notificationService.confirm({
        title: 'Eliminar cliente',
        message: `¿Seguro que quieres eliminar a «${client.name}»? Sus encargos no se borran.`,
        danger: true,
        acceptLabel: 'Sí, eliminar',
        cancelLabel: 'Cancelar',
      });
    } catch {
      return; // ha pulsado «Cancelar»
    }
    if (await this.clientService.removeById(client.id)) {
      this.notificationService.success({ header: 'Cliente eliminado', message: `Se ha eliminado a «${client.name}».` });
    }
    this.loadClients();
  }

  private ordersOf(client: IClient) {
    return this.orderService.getAll().filter((order) => order.client === client.id);
  }
}
