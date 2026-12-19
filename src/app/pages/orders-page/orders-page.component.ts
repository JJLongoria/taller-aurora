import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FormControl } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ColumnDefinition } from 'src/app/components/datatable/datatable.component';
import { SelectItem } from 'src/app/inputs/select-input/select-input.component';
import { ClientService } from 'src/app/services/client.service';
import { NotificationService } from 'src/app/services/notification.service';
import { OperationsService } from 'src/app/services/operations.service';
import { OrderService } from 'src/app/services/order.service';
import { calendarDay, firstValue, formatDay, formatDaysFromToday, formatMoney, isPendingOrder, orderDeliveryStatus } from 'src/libs/domain';
import { IOrder } from 'src/libs/types/order.interface';

type OrderView = 'pending' | 'delivered' | 'all';

@Component({
    selector: 'app-orders-page',
    templateUrl: './orders-page.component.html',
    styleUrls: ['./orders-page.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class OrdersPageComponent implements OnInit, OnDestroy {

  orders: IOrder[] = [];
  readonly columns: ColumnDefinition[] = [
    {
      name: 'estimatedDeliveryDate',
      label: 'Entrega',
      transform: (row: IOrder) => formatDay(row.deliveryDate || row.estimatedDeliveryDate),
      badge: (row: IOrder) => this.statusBadge(row),
      attributes: { style: 'white-space: nowrap;' },
    },
    {
      name: 'client',
      label: 'Para',
      link: { href: '/order/view/:id', params: { id: 'id' } },
      transform: (row: IOrder) => this.clientName(row),
      subtitle: (row: IOrder) => row.description,
    },
    { name: 'price', label: 'Precio', type: 'money' },
    {
      name: 'paidment',
      label: 'Cobrado',
      transform: (row: IOrder) => row.paid ? formatMoney(row.paidment) : 'Todavía no',
    },
    { name: 'name', label: 'Nº', attributes: { class: 'text-secondary' } },
  ];
  readonly viewOptions: SelectItem[] = [
    { label: 'Pendientes', value: 'pending' },
    { label: 'Entregados', value: 'delivered' },
    { label: 'Todos', value: 'all' },
  ];
  readonly viewControl = new FormControl<string | string[] | null>(['pending']);
  readonly searchText = (order: IOrder) => [order.name, order.description, this.clientName(order)];
  private readonly subscriptions = new Subscription();

  constructor(
    public readonly orderService: OrderService,
    private readonly clientService: ClientService,
    private readonly notificationService: NotificationService,
    private readonly operationsService: OperationsService,
    private readonly router: Router
  ) { }

  ngOnInit(): void {
    this.loadOrders();
    this.subscriptions.add(this.orderService.onLoad.subscribe(() => this.loadOrders()));
    this.subscriptions.add(this.clientService.onLoad.subscribe(() => this.loadOrders()));
    this.subscriptions.add(this.viewControl.valueChanges.subscribe(() => this.loadOrders()));
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  /** Los pendientes primero, del que antes hay que entregar al último; después los entregados, del más reciente. */
  loadOrders() {
    const view = (firstValue(this.viewControl.value) ?? 'pending') as OrderView;
    const day = (date: unknown) => calendarDay(date as Date) ?? 0;
    this.orders = this.orderService.getAll()
      .filter((order) => view === 'all' || (view === 'pending') === isPendingOrder(order))
      .sort((a, b) => {
        const pendingA = isPendingOrder(a);
        const pendingB = isPendingOrder(b);
        if (pendingA !== pendingB) {
          return pendingA ? -1 : 1;
        }
        return pendingA
          ? day(a.estimatedDeliveryDate) - day(b.estimatedDeliveryDate)
          : day(b.deliveryDate || b.estimatedDeliveryDate) - day(a.deliveryDate || a.estimatedDeliveryDate);
      });
  }

  view(order: IOrder) {
    this.router.navigate(['/order/view', order.id]);
  }

  edit(order: IOrder) {
    this.router.navigate(['/order/edit', order.id]);
  }

  async delete(order: IOrder) {
    try {
      await this.notificationService.confirm({
        title: 'Eliminar encargo',
        message: `¿Seguro que quieres eliminar el encargo de ${this.clientName(order)} (${order.name})?`
          + (order.productionRegistered ? ' Los materiales que se restaron al entregarlo no vuelven a lo que tienes.' : ''),
        danger: true,
        acceptLabel: 'Sí, eliminar',
        cancelLabel: 'Cancelar',
      });
    } catch {
      return; // ha pulsado «Cancelar»
    }
    if (await this.operationsService.deleteOrder(order.id)) {
      this.notificationService.success({ header: 'Encargo eliminado', message: `Se ha eliminado el encargo ${order.name}.` });
    }
    this.loadOrders();
  }

  private clientName(order: IOrder): string {
    return this.clientService.findById(firstValue(order.client as string | string[]) ?? '')?.name ?? '(sin cliente)';
  }

  private statusBadge(order: IOrder) {
    const status = orderDeliveryStatus(order, new Date());
    switch (status.kind) {
      case 'delivered': return { text: 'Entregado', variant: 'success' as const };
      case 'late': return { text: `Retrasado (${formatDaysFromToday(status.days)})`, variant: 'danger' as const };
      case 'today': return { text: 'Para hoy', variant: 'warning' as const };
      case 'soon': return { text: formatDaysFromToday(status.days), variant: 'info' as const };
      default: return undefined;
    }
  }
}
