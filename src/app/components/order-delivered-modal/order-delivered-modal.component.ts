import { Component, ElementRef, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { fromDateInputValue, toDateInputValue } from 'src/libs/domain';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { formIsReady } from 'src/app/base/detail-page/form-check';
import { DialogMode, DialogSize, ModalComponent } from 'src/app/base/modal/modal.component';
import { MaterialService } from 'src/app/services/material.service';
import { NotificationService } from 'src/app/services/notification.service';
import { OperationsService } from 'src/app/services/operations.service';
import { OrderService } from 'src/app/services/order.service';
import { describeProductionProblems } from 'src/libs/domain/production';
import { IOrder } from 'src/libs/types/order.interface';

@Component({
    selector: 'app-order-delivered-modal',
    templateUrl: './order-delivered-modal.component.html',
    styleUrls: ['./order-delivered-modal.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class OrderDeliveredModalComponent {

  @ViewChild('modal') private modal!: ModalComponent;
  @ViewChild('formElement') private formElement?: ElementRef<HTMLElement>;

  order: IOrder = {} as IOrder;
  mode: DialogMode = DialogMode.View;

  get title(): string {
    return 'Entregar encargo: ' + this.order.name;
  }

  get isViewAction() {
    return this.mode === DialogMode.View;
  }

  form = new FormGroup({
    paidment: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
    deliveryDate: new FormControl<Date | string | null>(null, [Validators.required]),
    registerProduction: new FormControl<boolean | null>(true),
  });

  constructor(
    private readonly orderService: OrderService,
    private readonly materialService: MaterialService,
    private readonly operationsService: OperationsService,
    private readonly notificationService: NotificationService,
  ) { }

  async open(orderId: string) {
    this.mode = DialogMode.Edit;
    this.form.reset();
    this.order = this.orderService.findById(orderId);
    this.form.setValue({
      paidment: this.order.paidment || this.order.price || null,
      deliveryDate: toDateInputValue(this.order.deliveryDate || new Date()),
      registerProduction: !this.order.productionRegistered,
    });
    return this.modal?.open(this.mode, {
      centered: true,
      size: DialogSize.lg,
    });
  }

  async save() {
    if (!formIsReady(this.form, this.formElement?.nativeElement, this.notificationService)) {
      return;
    }
    const registerProduction = !!this.form.value.registerProduction && !this.order.productionRegistered;
    if (registerProduction) {
      const problems = describeProductionProblems(this.operationsService.planOrderProduction(this.order), this.materialService.getAll());
      if (problems.length > 0) {
        try {
          await this.notificationService.confirm({
            title: 'Antes de restar los materiales',
            danger: false,
            message: problems.join(' '),
            acceptLabel: 'Entregar igualmente',
            cancelLabel: 'Cancelar',
          });
        } catch {
          return;
        }
      }
    }
    const delivered = await this.operationsService.deliverOrder(this.order.id, {
      paidment: this.form.value.paidment || 0,
      deliveryDate: fromDateInputValue(this.form.value.deliveryDate) ?? fromDateInputValue(new Date())!,
      registerProduction,
    });
    if (!delivered) {
      return; // no se ha guardado: ya se ha avisado y el formulario sigue abierto
    }
    this.notificationService.success({
      header: 'Encargo entregado',
      message: registerProduction
        ? `«${this.order.name}» está entregado y cobrado. He restado de lo que tienes los materiales de sus piezas.`
        : `«${this.order.name}» está entregado y cobrado.`,
    });
    this.modal.close(this.order);
  }

  cancel() {
    this.form.reset();
    this.modal.dismiss();
  }
}
