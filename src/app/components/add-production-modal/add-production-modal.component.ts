import { Component, ElementRef, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { formIsReady } from 'src/app/base/detail-page/form-check';
import { DialogMode, DialogSize, ModalComponent } from 'src/app/base/modal/modal.component';
import { MaterialService } from 'src/app/services/material.service';
import { NotificationService } from 'src/app/services/notification.service';
import { OperationsService, ProductionRequest } from 'src/app/services/operations.service';
import { ProductService } from 'src/app/services/product.service';
import { describeProductionProblems } from 'src/libs/domain/production';
import { IProduct, IProductVariant } from 'src/libs/types/product.interface';

@Component({
    selector: 'app-add-production-modal',
    templateUrl: './add-production-modal.component.html',
    styleUrls: ['./add-production-modal.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class AddProductionModalComponent {

  @ViewChild('modal') private modal!: ModalComponent;
  @ViewChild('formElement') private formElement?: ElementRef<HTMLElement>;

  product: IProduct = {} as IProduct;
  productVariant: IProductVariant = {} as IProductVariant;
  mode: DialogMode = DialogMode.View;

  get title(): string {
    return 'Piezas hechas: ' + [this.product?.name, this.productVariant.name].filter(Boolean).join(' · ');
  }

  form = new FormGroup({
    units: new FormControl<number | null>(null, [Validators.required, Validators.min(1)]),
  });

  constructor(
    private readonly productService: ProductService,
    private readonly materialService: MaterialService,
    private readonly operationsService: OperationsService,
    private readonly notificationService: NotificationService,
  ) { }

  async open(productId: string, variantId: string) {
    this.mode = DialogMode.Edit;
    this.form.reset();
    this.product = this.productService.findById(productId);
    this.productVariant = this.product?.variants?.find(v => v.id === variantId) ?? {} as IProductVariant;
    return this.modal?.open(this.mode, {
      centered: true,
      size: DialogSize.sm,
    });
  }

  async save() {
    if (!formIsReady(this.form, this.formElement?.nativeElement, this.notificationService)) {
      return;
    }
    const units = this.form.value.units || 0;
    const request: ProductionRequest[] = [{ productId: this.product.id, variantId: this.productVariant.id, units }];
    const problems = describeProductionProblems(this.operationsService.planProduction(request), this.materialService.getAll());
    if (problems.length > 0) {
      try {
        await this.notificationService.confirm({
          title: 'Antes de apuntar las piezas',
          danger: false,
          message: problems.join(' '),
          acceptLabel: 'Apuntarlas igualmente',
          cancelLabel: 'Cancelar',
        });
      } catch {
        return;
      }
    }
    if (!await this.operationsService.registerProduction(request)) {
      return; // no se ha guardado: ya se ha avisado y el formulario sigue abierto
    }
    this.notificationService.success({
      header: 'Piezas apuntadas',
      message: `${units} ${units === 1 ? 'pieza' : 'piezas'} de «${this.productVariant.name}». Ya he restado los materiales de lo que tienes.`,
    });
    this.modal.close(units);
  }

  cancel() {
    this.form.reset();
    this.modal.dismiss();
  }
}
