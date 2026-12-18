import { Component, ViewChild } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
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
  styleUrls: ['./add-production-modal.component.css']
})
export class AddProductionModalComponent {

  @ViewChild('modal') private modal!: ModalComponent;

  product: IProduct = {} as IProduct;
  productVariant: IProductVariant = {} as IProductVariant;
  mode: DialogMode = DialogMode.View;

  get title(): string {
    return 'Añadir producción: ' + this.productVariant.name;
  }

  get isViewAction() {
    return this.mode === DialogMode.View;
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
    const units = this.form.value.units || 0;
    const request: ProductionRequest[] = [{ productId: this.product.id, variantId: this.productVariant.id, units }];
    const problems = describeProductionProblems(this.operationsService.planProduction(request), this.materialService.getAll());
    if (problems.length > 0) {
      try {
        await this.notificationService.confirm({
          title: 'Antes de registrar la producción',
          danger: false,
          message: problems.join(' '),
          acceptLabel: 'Registrar igualmente',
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
      header: 'Producción registrada',
      message: `${units} ${units === 1 ? 'pieza' : 'piezas'} de «${this.productVariant.name}». Ya he descontado el material del almacén.`,
    });
    this.modal.close(units);
  }

  cancel() {
    this.form.reset();
    this.modal.dismiss();
  }
}
