import { Component, ElementRef, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormArray, FormControl, FormGroup, Validators } from '@angular/forms';
import { formIsReady } from 'src/app/base/detail-page/form-check';
import { DialogMode, DialogSize, ModalComponent } from 'src/app/base/modal/modal.component';
import { IpcService } from 'src/app/services/ipc.service';
import { NotificationService } from 'src/app/services/notification.service';
import { ProductService } from 'src/app/services/product.service';
import { IProductMaterial, IProductVariant } from 'src/libs/types/product.interface';
import { firstValue, formatMoney } from 'src/libs/domain/numbers';
import { VariantPricing } from 'src/libs/domain/pricing';
import { CoreUtils } from 'src/libs/utils/core.utils';
import { imageSrc } from 'src/libs/utils/image.utils';

/** Lo que devuelve la ventana al cerrarse bien. */
export interface VariantModalResult {
  /** La variante guardada (nueva o cambiada): la página la guarda en su producto. */
  saved?: IProductVariant;
  /**
   * Desde la ficha se ha pedido apuntar piezas hechas o una venta. La página lo abre cuando esta
   * ventana ya se ha cerrado, para no poner una ventana encima de otra (U29).
   */
  next?: 'production' | 'sale';
}

/** Una línea de material: cuál, cuánto lleva una pieza y en qué escala. */
function materialLine() {
  return new FormGroup({
    materialId: new FormControl<string | string[] | null>(null, [Validators.required]),
    scale: new FormControl<string | string[] | null>(null, [Validators.required]),
    quantity: new FormControl<number | null>(null, [Validators.required, Validators.min(0.0001)]),
    normalizedQuantity: new FormControl<number | null>(null),
    cost: new FormControl<number | null>(null),
    price: new FormControl<number | null>(null),
  });
}

@Component({
    selector: 'app-product-variant-modal',
    templateUrl: './product-variant-modal.component.html',
    styleUrls: ['./product-variant-modal.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ProductVariantModalComponent implements OnInit {

  @ViewChild('modal') private modal!: ModalComponent;
  @ViewChild('formElement') private formElement?: ElementRef<HTMLElement>;
  productVariant: IProductVariant = {} as IProductVariant;
  productId: string = '';
  mode: DialogMode = DialogMode.View;
  /** La foto se ve en grande dentro de la misma ventana, sin abrir otra encima (U29). */
  imageExpanded = false;
  readonly money = (value: number | null | undefined) => formatMoney(value ?? 0);

  get title(): string {
    if (this.isNewAction) {
      return 'Nueva variante';
    }
    if (this.isEditAction) {
      return 'Editar: ' + this.productVariant.name;
    }
    return this.productVariant.name;
  }

  get isViewAction() {
    return this.mode === DialogMode.View;
  }

  get isEditAction() {
    return this.mode === DialogMode.Edit;
  }

  get isNewAction() {
    return this.mode === DialogMode.New;
  }

  form = new FormGroup({
    name: new FormControl<string | null>(null, [Validators.required]),
    description: new FormControl<string | null>(null),
    tools: new FormControl<string | string[] | null>(null),
    materials: new FormArray([materialLine()]),
  });
  tmpImg = '';
  imgPath = '';
  previewSrc = '';

  /** Coste, coste con imprevistos y PVP sugerido de lo que hay en el formulario. */
  pricing?: VariantPricing;

  get hasMissingItems(): boolean {
    return !!this.pricing && (this.pricing.missingMaterialIds.length > 0 || this.pricing.missingToolIds.length > 0);
  }

  constructor(
    private readonly notificationService: NotificationService,
    private readonly productService: ProductService,
    private readonly ipcService: IpcService
  ) { }

  get pricingHelp() {
    return this.productService.pricingHelp;
  }

  ngOnInit(): void {
    this.form.controls.tools.valueChanges.subscribe(() => this.calculateCost());
  }

  /**
   * Abre la ventana. Se resuelve con lo que haya que hacer después (`VariantModalResult`) y se
   * rechaza si se cierra sin guardar.
   */
  async open(mode?: DialogMode, productVariant?: IProductVariant, productId?: string): Promise<VariantModalResult> {
    this.mode = mode || DialogMode.New;
    this.productVariant = productVariant || {} as IProductVariant;
    this.productId = productId || '';
    // La ventana es la misma para todas las variantes: nada de la anterior (ni su foto) debe quedar.
    this.imageExpanded = false;
    this.tmpImg = '';
    this.imgPath = this.productVariant.image || '';
    this.previewSrc = imageSrc(this.imgPath);
    this.form.reset();
    this.mapProductVariantToForm();
    return this.modal?.open(this.mode, {
      centered: true,
      size: DialogSize.xl,
    });
  }

  async save() {
    if (!formIsReady(this.form, this.formElement?.nativeElement, this.notificationService)) {
      return;
    }
    const variant = this.formToProductVariant();
    const ids = variant.materials.map((line) => line.materialId);
    if (ids.some((id, index) => ids.indexOf(id) !== index)) {
      this.notificationService.error({
        header: 'Hay un material repetido',
        message: 'Mami, has puesto el mismo material dos veces en esta variante... 😋 Deja solo una línea y pon en ella la cantidad total.',
      });
      return;
    }
    this.tmpImg = '';
    this.modal.close({ saved: variant } as VariantModalResult);
  }

  /** «Cancelar», «Cerrar» o la ×: si hay cambios sin guardar, pregunta antes. */
  async cancel() {
    if (!this.isViewAction && (this.form.dirty || this.tmpImg)) {
      try {
        await this.notificationService.confirm({
          title: '¿Salir sin guardar?',
          message: 'Has cambiado cosas de esta variante que todavía no están guardadas. Si sales ahora, se perderán.',
          danger: true,
          acceptLabel: 'Salir sin guardar',
          cancelLabel: 'Seguir aquí',
        });
      } catch {
        return; // ha pulsado «Seguir aquí»
      }
    }
    if (this.tmpImg) {
      this.ipcService.invoke('deleteImage', this.tmpImg);
      this.tmpImg = '';
    }
    this.modal.dismiss();
  }

  /** «Apuntar piezas hechas» o «Apuntar una venta»: cierra esta ventana y la página abre lo pedido. */
  handOff(next: 'production' | 'sale') {
    this.modal.close({ next } as VariantModalResult);
  }

  private mapProductVariantToForm() {
    this.form.controls.materials.clear();
    for (const _ of this.productVariant.materials || []) {
      this.form.controls.materials.push(materialLine());
    }
    if (this.isNewAction && this.form.controls.materials.length === 0) {
      this.form.controls.materials.push(materialLine());
    }
    this.form.controls.name.setValue(this.productVariant.name ?? null);
    this.form.controls.description.setValue(this.productVariant.description ?? null);
    this.form.controls.tools.setValue(CoreUtils.forceArray(this.productVariant.tools || []) as string[]);
    if (this.productVariant.materials?.length) {
      this.form.controls.materials.setValue(this.productVariant.materials.map((line) => ({
        materialId: line.materialId,
        scale: CoreUtils.forceArray(line.scale),
        quantity: line.quantity,
        normalizedQuantity: line.normalizedQuantity || null,
        cost: null,
        price: null,
      })));
    }
    this.form.markAsPristine();
    this.calculateCost();
  }

  /** Una variante nueva con lo del formulario; la de antes no se toca hasta guardar. */
  private formToProductVariant(): IProductVariant {
    const materials: IProductMaterial[] = this.form.controls.materials.controls.map((line) => ({
      materialId: firstValue(line.controls.materialId.value) ?? '',
      scale: firstValue(line.controls.scale.value) ?? '',
      quantity: line.controls.quantity.value ?? 0,
      normalizedQuantity: line.controls.normalizedQuantity.value ?? 0,
    } as IProductMaterial));
    return {
      ...this.productVariant,
      id: this.productVariant.id || CoreUtils.createUUID(),
      name: this.form.controls.name.value || '',
      description: this.form.controls.description.value || '',
      materials,
      tools: CoreUtils.forceArray(this.form.controls.tools.value || []).filter(Boolean) as string[],
      image: this.imgPath,
    };
  }

  addMaterial() {
    this.form.controls.materials.push(materialLine());
    this.form.markAsDirty();
  }

  removeMaterial(index: number) {
    this.form.controls.materials.removeAt(index);
    this.form.markAsDirty();
    this.calculateCost();
  }

  calculateCost() {
    this.pricing = this.productService.variantPricing({
      materials: this.form.controls.materials.controls
        .map((line) => ({
          materialId: firstValue(line.controls.materialId.value) ?? '',
          scale: firstValue(line.controls.scale.value) ?? '',
          quantity: line.controls.quantity.value ?? 0,
          normalizedQuantity: line.controls.normalizedQuantity.value ?? undefined,
        }))
        .filter((line) => line.materialId),
      tools: CoreUtils.forceArray<string>(this.form.controls.tools.value || []).filter(Boolean),
    });
  }

  edit() {
    this.mode = DialogMode.Edit;
    this.imageExpanded = false;
  }

  clickOnImage() {
    if (!this.isViewAction) {
      this.ipcService.invoke<string | undefined>('selectImage').then((filePath) => {
        if (!filePath) {
          return;
        }
        if (this.tmpImg) {
          this.ipcService.invoke('deleteImage', this.tmpImg);
        }
        this.tmpImg = filePath;
        this.imgPath = filePath;
        this.previewSrc = imageSrc(this.imgPath);
      }).catch((error) => {
        console.error(error);
      });
    } else if (this.imgPath) {
      this.imageExpanded = !this.imageExpanded;
    }
  }

}
