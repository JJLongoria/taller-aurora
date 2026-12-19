import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { DetailPage } from 'src/app/base/detail-page/detail-page';
import { ColumnDefinition } from 'src/app/components/datatable/datatable.component';
import { ClientService } from 'src/app/services/client.service';
import { OrderService } from 'src/app/services/order.service';
import { IClient, IClientInput } from 'src/libs/types/client.interface';
import { IOrder } from 'src/libs/types/order.interface';
import { formatDay } from 'src/libs/domain';

@Component({
    selector: 'app-client-page',
    templateUrl: './client-page.component.html',
    styleUrls: ['./client-page.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ClientPageComponent extends DetailPage implements OnInit {

  client: IClientInput = {} as IClientInput;
  form = new FormGroup({
    id: new FormControl<string | null>(null),
    name: new FormControl<string | null>(null, [Validators.required]),
    alias: new FormControl<string | null>(null),
    phone: new FormControl<string | null>(null),
    email: new FormControl<string | null>(null),
    address: new FormControl<string | null>(null),
    notes: new FormControl<string | null>(null),
  });
  columns: ColumnDefinition[] = [
    {
      name: 'name',
      label: 'Nº',
      type: 'string',
      link: {
        href: '/order/view/:id',
        params: {
          id: 'id',
        }
      },
    },
    {
      name: 'estimatedDeliveryDate',
      label: 'Entrega',
      type: 'date',
      transform: (row: IOrder) => formatDay(row.deliveryDate || row.estimatedDeliveryDate),
    },
    {
      name: 'description',
      label: 'Qué te pidió',
      type: 'string',
    },
    {
      name: 'price',
      label: 'Precio',
      type: 'money',
    },
    {
      name: 'paidment',
      label: 'Cobrado',
      type: 'money',
      transform: (row: IOrder) => row.paid ? row.paidment : 'Todavía no',
    },
    {
      name: 'profit',
      label: 'Ganancia',
      type: 'money',
      transform: (row: IOrder) => row.paid ? row.profit : '',
    },
  ];

  get title(): string {
    if (this.action === 'new') {
      return 'Nuevo cliente';
    }
    if (this.action === 'edit') {
      return 'Editar: ' + this.client.name;
    }
    return this.client.name;
  }
  loadingOrders = false;
  get orders() {
    return this.orderService.find({ client: this.client.id });
  }

  constructor(
    private readonly clientService: ClientService,
    private readonly orderService: OrderService,
    private readonly activatedRoute: ActivatedRoute,
    private readonly router: Router,
  ) {
    super();
    this.action = this.activatedRoute.snapshot.paramMap.get('action') || 'new';
    const id = this.activatedRoute.snapshot.paramMap.get('id');
    if (id) {
      this.client = this.clientService.findById(id) || {} as IClientInput;
      this.mapClientToForm();
    }
  }

  ngOnInit(): void {
  }

  async save(createNew: boolean) {
    if (!this.formIsReady()) {
      return;
    }
    this.mapFormToClient();
    const client = this.client as IClient;
    const saved = this.isNewAction ? await this.clientService.addOne(client) : await this.clientService.saveOne(client);
    if (!saved) {
      return; // no se ha guardado: ya se ha avisado y el formulario sigue como estaba
    }
    if (createNew) {
      this.client = {} as IClientInput;
      this.form.reset();
    }
    this.afterSave('Cliente guardado', `«${client.name}» está guardado.`, createNew);
  }

  /** Un encargo nuevo con este cliente ya elegido. */
  newOrder() {
    this.router.navigate(['/order', 'new'], { queryParams: { client: this.client.id } });
  }

  private mapClientToForm() {
    this.form.patchValue({
      id: this.client.id,
      name: this.client.name,
      alias: this.client.alias,
      phone: this.client.phone ?? null,
      email: this.client.email ?? null,
      address: this.client.address ?? null,
      notes: this.client.notes ?? null,
    });
  }

  private mapFormToClient() {
    const text = (value: string | null) => value?.trim() || undefined;
    this.client = {
      id: this.client.id,
      name: this.form.controls.name.value?.trim() || '',
      alias: this.form.controls.alias.value?.trim() || '',
      phone: text(this.form.controls.phone.value),
      email: text(this.form.controls.email.value),
      address: text(this.form.controls.address.value),
      notes: text(this.form.controls.notes.value),
    };
  }

  edit() {
    this.action = 'edit';
  }

}
