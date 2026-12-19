import { Component, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormArray, FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { DetailPage } from 'src/app/base/detail-page/detail-page';
import { OrderDeliveredModalComponent } from 'src/app/components/order-delivered-modal/order-delivered-modal.component';
import { ClientService } from 'src/app/services/client.service';
import { OperationsService } from 'src/app/services/operations.service';
import { OrderService } from 'src/app/services/order.service';
import { ProductService } from 'src/app/services/product.service';
import {
  firstValue, formatDay, formatDaysFromToday, formatMoney, fromDateInputValue, orderDeliveryStatus, roundMoney, toDateInputValue,
} from 'src/libs/domain';
import { IOrder, IOrderInput, IOrderProduct } from 'src/libs/types/order.interface';
import { CoreUtils } from 'src/libs/utils/core.utils';

/** Una pieza del encargo. Si se elige un producto, hay que decir también la variante y cuántas. */
function pieceGroup() {
  return new FormGroup({
    productId: new FormControl<string | string[] | null>(null),
    productVariantId: new FormControl<string | string[] | null>(null, [Validators.required]),
    quantity: new FormControl<number | null>(null, [Validators.required, Validators.min(1)]),
    cost: new FormControl<number | null>(null),
  });
}

@Component({
    selector: 'app-order-page',
    templateUrl: './order-page.component.html',
    styleUrls: ['./order-page.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class OrderPageComponent extends DetailPage implements OnInit {

  @ViewChild('orderDeliveredModal') private orderDeliveredModal!: OrderDeliveredModalComponent;
  order: IOrderInput = {} as IOrderInput;
  form = new FormGroup({
    id: new FormControl<string | null>(null),
    clientId: new FormControl<string | string[] | null>(null, [Validators.required]),
    description: new FormControl<string | null>(null),
    products: new FormArray([pieceGroup()]),
    /** El precio acordado con la clienta (U22). Se propone el PVP sugerido, pero lo decide ella. */
    price: new FormControl<number | null>(null, [Validators.min(0)]),
    costPrice: new FormControl<number | null>(null),
    estimatedCostPrice: new FormControl<number | null>(null),
    estimatedProfit: new FormControl<number | null>(null),
    estimatedDeliveryDate: new FormControl<string | null>(null, [Validators.required]),
  });
  /** PVP sugerido para las piezas elegidas (coste con imprevistos × multiplicador de «Ajustes»). */
  suggestedPrice = 0;
  readonly money = (value: number | null | undefined) => formatMoney(value ?? 0);
  readonly day = (value: Date | string | undefined) => value ? formatDay(value) : '';

  get title(): string {
    if (this.action === 'new') {
      return 'Nuevo encargo';
    }
    const client = this.clientService.findById(this.order.client)?.name;
    const name = client ? `${this.order.name} · ${client}` : this.order.name || '';
    return this.action === 'edit' ? 'Editar: ' + name : name;
  }

  /** Ya hay un precio acordado (sin él, «Ganarás unos» no tiene sentido). */
  get hasPrice(): boolean {
    const price = this.form.controls.price.value;
    return price !== null && price !== undefined && `${price}` !== '';
  }

  /** «Retrasado: tenía que estar hace 2 días», «Para hoy», «Entregado el 6/12/2026»... */
  get pricingHelp() {
    return this.productService.pricingHelp;
  }

  get statusText(): string {
    const status = orderDeliveryStatus(this.order as IOrder, new Date());
    switch (status.kind) {
      case 'delivered': return `Entregado el ${this.day(this.order.deliveryDate)}.`;
      case 'late': return `Retrasado: tenía que estar ${formatDaysFromToday(status.days)}.`;
      case 'today': return 'Hay que entregarlo hoy.';
      case 'soon':
      case 'later': return `Hay que entregarlo ${formatDaysFromToday(status.days)} (${this.day(this.order.estimatedDeliveryDate)}).`;
      default: return 'Todavía sin entregar.';
    }
  }

  constructor(
    public readonly clientService: ClientService,
    private readonly orderService: OrderService,
    private readonly productService: ProductService,
    private readonly operationsService: OperationsService,
    private readonly activatedRoute: ActivatedRoute
  ) {
    super();
    // Lo que ganará se actualiza también al cambiar el precio a mano.
    this.form.controls.price.valueChanges.subscribe(() => this.updateProfit());
  }

  ngOnInit(): void {
    this.action = this.activatedRoute.snapshot.paramMap.get('action') || 'new';
    const id = this.activatedRoute.snapshot.paramMap.get('id');
    if (id) {
      const found = this.orderService.findById(id);
      this.order = found ? CoreUtils.clone(found) : {} as IOrderInput;
      setTimeout(() => {
        this.mapOrderToForm();
      }, 20);
    }
    // Desde la ficha de un cliente: «Nuevo encargo» ya lo trae elegido.
    const client = this.activatedRoute.snapshot.queryParamMap.get('client');
    if (!id && client && this.clientService.findById(client)) {
      // Como al abrir un encargo: el buscador de clientes tiene que estar ya listo.
      setTimeout(() => this.form.controls.clientId.setValue(client), 20);
    }
  }

  async save(createNew: boolean) {
    // Las filas de pieza sin nada elegido no cuentan: ni se comprueban ni se guardan,
    // pero se quedan en la pantalla si falta algo (para elegir ahí la pieza).
    const empty = this.emptyPieces();
    empty.forEach((piece) => piece.disable({ emitEvent: false }));
    const ready = this.formIsReady();
    empty.forEach((piece) => {
      piece.enable({ emitEvent: false });
      piece.markAsUntouched();
    });
    if (!ready) {
      return;
    }
    empty.forEach((piece) => this.form.controls.products.removeAt(this.form.controls.products.controls.indexOf(piece)));
    this.mapFormToOrder();
    const order = this.order as IOrder;
    // Si está pagado cuenta como vendido, también si se marca desde aquí (L11).
    if (!await this.operationsService.saveOrder(order, this.isNewAction)) {
      return; // no se ha guardado: ya se ha avisado y el formulario sigue como estaba
    }
    if (createNew) {
      this.order = {} as IOrderInput;
      this.suggestedPrice = 0;
      this.form.reset();
      this.form.controls.products.clear();
      this.form.controls.products.push(pieceGroup());
    }
    this.afterSave('Encargo guardado', `El encargo ${order.name} está guardado.`, createNew);
  }

  /** Las filas de pieza que se han dejado sin elegir nada. */
  private emptyPieces() {
    return this.form.controls.products.controls.filter((piece) =>
      !firstValue(piece.controls.productId.value) && !firstValue(piece.controls.productVariantId.value));
  }

  private mapOrderToForm() {
    this.form.controls.products.clear();
    (this.order.products ?? []).forEach(() => this.form.controls.products.push(pieceGroup()));
    this.form.patchValue({
      id: this.order.id,
      clientId: this.order.client,
      description: this.order.description,
      products: CoreUtils.forceArray<IOrderProduct>(this.order.products || []).map((product: IOrderProduct) => ({
        productId: product.productId,
        productVariantId: product.productVariantId,
        quantity: product.quantity,
      })),
      price: this.order.price,
      costPrice: this.order.costPrice,
      estimatedCostPrice: this.order.estimatedCostPrice,
      estimatedProfit: this.order.estimatedProfit,
      estimatedDeliveryDate: toDateInputValue(this.order.estimatedDeliveryDate) || null
    });
    this.suggestedPrice = this.productService.suggestedPriceOf(this.order.costPrice || 0);
    this.form.markAsPristine();
  }

  private mapFormToOrder() {
    const value = this.form.controls;
    this.order = {
      id: this.order.id,
      name: this.order.name,
      number: this.order.number,
      description: value.description.value || '',
      client: firstValue(value.clientId.value) || '',
      products: CoreUtils.forceArray(value.products.value || []).map((product: any) => ({
        productId: firstValue(product.productId) || '',
        productVariantId: firstValue(product.productVariantId) || '',
        quantity: product.quantity || 0,
      })),
      price: value.price.value || 0,
      costPrice: value.costPrice.value || 0,
      estimatedCostPrice: value.estimatedCostPrice.value || 0,
      estimatedProfit: value.estimatedProfit.value || 0,
      // Lo de la entrega y el cobro solo se cambia con «Encargo entregado».
      paid: this.order.paid || false,
      paidment: this.order.paidment || 0,
      profit: this.order.profit || 0,
      deliveryDate: this.order.deliveryDate,
      estimatedDeliveryDate: fromDateInputValue(value.estimatedDeliveryDate.value) ?? fromDateInputValue(new Date())!,
      productionRegistered: this.order.productionRegistered,
    };
  }

  removeProduct(index: number) {
    this.form.controls.products.removeAt(index);
    this.form.markAsDirty();
    this.calculateCost();
  }

  addProduct() {
    this.form.controls.products.push(pieceGroup());
  }

  costChange() {
    this.calculateCost();
  }

  calculateCost() {
    let cost = 0;
    for (const productData of this.form.controls.products.controls) {
      cost += productData.controls.cost.value || 0;
    }
    // Mismos % de imprevistos y multiplicador que los productos (se cambian en «Ajustes», L19).
    this.form.controls.costPrice.setValue(roundMoney(cost));
    this.form.controls.estimatedCostPrice.setValue(this.productService.estimatedCostOf(cost));
    this.suggestedPrice = this.productService.suggestedPriceOf(cost);
    // En un encargo nuevo se propone el PVP sugerido mientras no escriba otro precio.
    const price = this.form.controls.price;
    if (!this.isViewAction && (price.value === null || (this.isNewAction && !price.dirty))) {
      price.setValue(this.suggestedPrice || null);
    }
    this.updateProfit();
  }

  useSuggestedPrice() {
    this.form.controls.price.setValue(this.suggestedPrice);
    this.form.controls.price.markAsDirty();
  }

  private updateProfit() {
    const price = this.form.controls.price.value || 0;
    const estimatedCost = this.form.controls.estimatedCostPrice.value || 0;
    this.form.controls.estimatedProfit.setValue(roundMoney(price - estimatedCost), { emitEvent: false });
  }

  edit() {
    this.action = 'edit';
    setTimeout(() => {
      this.mapOrderToForm();
    }, 20);
  }

  async deliveredOrder() {
    try {
      await this.orderDeliveredModal.open(this.order.id || '');
      const delivered = this.orderService.findById(this.order.id || '');
      this.order = delivered ? CoreUtils.clone(delivered) : {} as IOrderInput;
      setTimeout(() => {
        this.mapOrderToForm();
      }, 20);
    } catch {
      // Cerró la ventana sin guardar.
    }
  }

}
