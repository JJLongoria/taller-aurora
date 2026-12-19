import { Component, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { DetailPage } from 'src/app/base/detail-page/detail-page';
import { ColumnDefinition } from 'src/app/components/datatable/datatable.component';
import { ClientService } from 'src/app/services/client.service';
import { OrderService } from 'src/app/services/order.service';
import {
  CLIENT_KINDS, CLIENT_SOURCES, clientOrdersSummary, ClientOrdersSummary, daysInMonth, firstValue, formatBirthday, formatDay, formatMoney,
  instagramUrl, instagramUser, isValidBirthday, MONTH_NAMES, normalizeTaxId, provinceFromPostalCode,
} from 'src/libs/domain';
import { ClientKind, ClientSource, IClient, IClientInput } from 'src/libs/types/client.interface';
import { IOrder } from 'src/libs/types/order.interface';

type Option = { value: string; label: string };
type ClientField = keyof ClientPageComponent['form']['controls'];

const MONTH_OPTIONS: Option[] = MONTH_NAMES.map((name, index) => ({ value: String(index + 1), label: name }));
const dayOptions = (days: number): Option[] => Array.from({ length: days }, (_, index) => ({ value: String(index + 1), label: String(index + 1) }));

/** El usuario de Instagram tiene que poder leerse (con o sin «@», o el enlace a su perfil). */
function instagramValidator(control: AbstractControl): ValidationErrors | null {
  return control.value?.trim() && !instagramUser(control.value) ? { pattern: true } : null;
}

/** Del cumpleaños hacen falta el día y el mes: si solo está uno, falta el otro. */
function requiredWith(other: () => AbstractControl): (control: AbstractControl) => ValidationErrors | null {
  return (control) => !control.value && !!other().value ? { required: true } : null;
}

@Component({
    selector: 'app-client-page',
    templateUrl: './client-page.component.html',
    styleUrls: ['./client-page.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ClientPageComponent extends DetailPage implements OnDestroy {

  client: IClientInput = {} as IClientInput;
  form = new FormGroup({
    id: new FormControl<string | null>(null),
    name: new FormControl<string | null>(null, [Validators.required]),
    alias: new FormControl<string | null>(null),
    kind: new FormControl<string | string[] | null>('person'),
    taxId: new FormControl<string | null>(null),
    phone: new FormControl<string | null>(null),
    otherPhone: new FormControl<string | null>(null),
    email: new FormControl<string | null>(null),
    instagram: new FormControl<string | null>(null, [instagramValidator]),
    address: new FormControl<string | null>(null),
    postalCode: new FormControl<string | null>(null),
    city: new FormControl<string | null>(null),
    province: new FormControl<string | null>(null),
    birthdayDay: new FormControl<string | string[] | null>(''),
    birthdayMonth: new FormControl<string | string[] | null>(''),
    source: new FormControl<string | string[] | null>(''),
    ringSize: new FormControl<string | null>(null),
    wristSize: new FormControl<string | null>(null),
    necklaceLength: new FormControl<string | null>(null),
    notes: new FormControl<string | null>(null),
  });
  readonly kinds = CLIENT_KINDS;
  readonly sources = CLIENT_SOURCES;
  readonly months = MONTH_OPTIONS;
  /** Los días del mes elegido (sin mes, 31). */
  days = dayOptions(31);
  readonly money = formatMoney;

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
  get ordersSummary(): ClientOrdersSummary {
    return clientOrdersSummary(this.orders);
  }

  /** «E-00000004, para el 22/12/2026» o «..., entregado el 7/12/2026». */
  get lastOrderText(): string {
    const last = this.ordersSummary.last;
    if (!last) {
      return '';
    }
    return last.deliveryDate
      ? `${last.name}, entregado el ${formatDay(last.deliveryDate)}`
      : `${last.name}, para el ${formatDay(last.estimatedDeliveryDate)}`;
  }

  /** «24 de diciembre», o vacío si no está apuntado. */
  get birthdayText(): string {
    const { birthdayDay, birthdayMonth } = this.form.controls;
    return formatBirthday({ day: Number(firstValue(birthdayDay.value)), month: Number(firstValue(birthdayMonth.value)) });
  }

  /** El enlace a su perfil de Instagram, si el usuario se puede leer. */
  get instagramLink(): string | undefined {
    const user = instagramUser(this.form.controls.instagram.value);
    return user ? instagramUrl(user) : undefined;
  }

  /** La provincia que se puso sola con el código postal: se cambia si cambia el código, pero no si la ha escrito ella. */
  private autoProvince?: string;
  private readonly subscriptions = new Subscription();

  constructor(
    private readonly clientService: ClientService,
    private readonly orderService: OrderService,
    private readonly activatedRoute: ActivatedRoute,
    private readonly router: Router,
  ) {
    super();
    const { birthdayDay, birthdayMonth, postalCode } = this.form.controls;
    birthdayDay.addValidators(requiredWith(() => birthdayMonth));
    birthdayMonth.addValidators(requiredWith(() => birthdayDay));
    this.subscriptions.add(birthdayDay.valueChanges.subscribe(() => birthdayMonth.updateValueAndValidity({ emitEvent: false })));
    this.subscriptions.add(birthdayMonth.valueChanges.subscribe((month) => this.monthChanged(month)));
    this.subscriptions.add(postalCode.valueChanges.subscribe((code) => this.fillProvince(code)));

    this.action = this.activatedRoute.snapshot.paramMap.get('action') || 'new';
    const id = this.activatedRoute.snapshot.paramMap.get('id');
    if (id) {
      this.client = this.clientService.findById(id) || {} as IClientInput;
      this.mapClientToForm();
    }
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  /** Mirando la ficha, un apartado sin nada apuntado no se enseña. */
  hasAny(...names: ClientField[]): boolean {
    return !this.isViewAction || names.some((name) => !!firstValue(this.form.controls[name].value));
  }

  /** Mirando la ficha de alguien de quien solo se sabe el nombre. */
  get onlyName(): boolean {
    return this.isViewAction && !this.hasAny('phone', 'otherPhone', 'email', 'instagram', 'address', 'postalCode', 'city', 'province',
      'birthdayMonth', 'source', 'notes', 'ringSize', 'wristSize', 'necklaceLength');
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
      this.autoProvince = undefined;
      this.form.reset({ kind: 'person', birthdayDay: '', birthdayMonth: '', source: '' });
    }
    this.afterSave('Cliente guardado', `«${client.name}» está guardado.`, createNew);
  }

  /** Un encargo nuevo con este cliente ya elegido. */
  newOrder() {
    this.router.navigate(['/order', 'new'], { queryParams: { client: this.client.id } });
  }

  edit() {
    this.action = 'edit';
  }

  /** Solo los días que tiene ese mes; si el elegido no cabe (un 31 en abril), hay que volver a elegirlo. */
  private monthChanged(month: string | string[] | null) {
    const { birthdayDay } = this.form.controls;
    const days = daysInMonth(Number(firstValue(month)) || 1);
    if (days !== this.days.length) {
      this.days = dayOptions(days);
    }
    if (Number(firstValue(birthdayDay.value)) > days) {
      birthdayDay.setValue('');
    }
    birthdayDay.updateValueAndValidity({ emitEvent: false });
  }

  private fillProvince(code: string | null) {
    const { province } = this.form.controls;
    const found = provinceFromPostalCode(code);
    if (found && (!province.value?.trim() || province.value === this.autoProvince)) {
      province.setValue(found);
      this.autoProvince = found;
    }
  }

  private mapClientToForm() {
    const client = this.client;
    this.form.patchValue({
      id: client.id,
      name: client.name,
      alias: client.alias,
      kind: client.kind ?? 'person',
      taxId: client.taxId ?? null,
      phone: client.phone ?? null,
      otherPhone: client.otherPhone ?? null,
      email: client.email ?? null,
      instagram: client.instagram ? `@${client.instagram}` : null,
      address: client.address ?? null,
      postalCode: client.postalCode ?? null,
      city: client.city ?? null,
      province: client.province ?? null,
      birthdayMonth: isValidBirthday(client.birthday) ? String(client.birthday.month) : '',
      birthdayDay: isValidBirthday(client.birthday) ? String(client.birthday.day) : '',
      source: client.source ?? '',
      ringSize: client.ringSize ?? null,
      wristSize: client.wristSize ?? null,
      necklaceLength: client.necklaceLength ?? null,
      notes: client.notes ?? null,
    });
    // La provincia guardada es suya: no se cambia sola.
    this.autoProvince = undefined;
  }

  private mapFormToClient() {
    const controls = this.form.controls;
    const text = (value: string | null) => value?.trim() || undefined;
    const birthday = { day: Number(firstValue(controls.birthdayDay.value)), month: Number(firstValue(controls.birthdayMonth.value)) };
    this.client = {
      id: this.client.id,
      name: controls.name.value?.trim() || '',
      alias: controls.alias.value?.trim() || '',
      kind: (firstValue(controls.kind.value) || 'person') as ClientKind,
      taxId: normalizeTaxId(controls.taxId.value),
      phone: text(controls.phone.value),
      otherPhone: text(controls.otherPhone.value),
      email: text(controls.email.value),
      instagram: instagramUser(controls.instagram.value),
      address: text(controls.address.value),
      postalCode: text(controls.postalCode.value),
      city: text(controls.city.value),
      province: text(controls.province.value),
      birthday: isValidBirthday(birthday) ? birthday : undefined,
      source: (firstValue(controls.source.value) || undefined) as ClientSource | undefined,
      ringSize: text(controls.ringSize.value),
      wristSize: text(controls.wristSize.value),
      necklaceLength: text(controls.necklaceLength.value),
      notes: text(controls.notes.value),
    };
  }
}
