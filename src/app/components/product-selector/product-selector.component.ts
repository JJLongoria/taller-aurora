import { Component, EventEmitter, Input, OnInit, Output, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { ProductService } from 'src/app/services/product.service';
import { firstValue, formatMoney } from 'src/libs/domain';
import { IProduct, IProductVariant } from 'src/libs/types/product.interface';
import { ProductVariantViewerModalComponent } from '../product-variant-viewer-modal/product-variant-viewer-modal.component';
import { ProductViewerModalComponent } from '../product-viewer-modal/product-viewer-modal.component';

@Component({
    selector: 'app-product-selector',
    templateUrl: './product-selector.component.html',
    styleUrls: ['./product-selector.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ProductSelectorComponent implements OnInit {

  @ViewChild('productViewerModal') private productViewerModal!: ProductViewerModalComponent;
  @ViewChild('productVariantViewerModal') private productVariantViewerModal!: ProductVariantViewerModalComponent;
  @Output() onRemove: EventEmitter<number> = new EventEmitter<number>();
  @Output() onCostChange: EventEmitter<IProduct> = new EventEmitter<IProduct>();
  @Input() isViewAction: boolean = false;
  @Input() isEditAction: boolean = false;
  @Input() isNewAction: boolean = true;
  @Input() index = 0;
  @Input() showCost = true;

  /** Lo que cuestan las piezas de esta línea (con su cantidad). */
  get costText(): string {
    const cost = this.formGroup.controls.cost.value;
    return cost === null || cost === undefined ? '—' : formatMoney(cost);
  }
  @Input() formGroup = new FormGroup({
    productId: new FormControl<string | string[] | null>(null, [Validators.required]),
    productVariantId: new FormControl<string | string[] | null>(null, [Validators.required]),
    quantity: new FormControl<number | null>(null, [Validators.required, Validators.min(0.001)]),
    cost: new FormControl<number | null>(null, [Validators.required]),
  });
  productVariants: IProductVariant[] = [];
  product?: IProduct;
  variant?: IProductVariant;
  loadingVariants = false;

  constructor(
    public readonly productService: ProductService
  ) { }

  ngOnInit(): void {
    this.formGroup.controls.productId.valueChanges.subscribe(() => {
      this.loadProduct();
      // La variante elegida era de otro producto: hay que elegirla otra vez.
      const variantId = firstValue(this.formGroup.controls.productVariantId.value);
      if (variantId && !this.productVariants.some((variant) => variant.id === variantId)) {
        this.formGroup.controls.productVariantId.setValue(null);
      }
      this.loadVariant();
      this.updateCost();
    });
    this.formGroup.controls.productVariantId.valueChanges.subscribe(() => {
      this.loadVariant();
      this.updateCost();
    });
    this.formGroup.controls.quantity.valueChanges.subscribe(() => this.updateCost());
    this.loadProduct();
    this.loadVariant();
    if (this.formGroup.controls.quantity.value) {
      this.updateCost();
    }
  }

  private loadProduct() {
    this.product = this.productService.findById(firstValue(this.formGroup.controls.productId.value) || '');
    this.productVariants = this.product?.variants || [];
  }

  private loadVariant() {
    const variantId = firstValue(this.formGroup.controls.productVariantId.value);
    this.variant = variantId && this.product ? this.product.variants?.find(v => v.id === variantId) : undefined;
  }

  /** Coste de estas piezas: el de la variante por cuántas. Se recalcula al cambiar cualquiera de las tres cosas. */
  private updateCost() {
    const quantity = this.formGroup.controls.quantity.value || 0;
    const cost = this.product && this.variant ? this.productService.calculateVariantCost(this.variant) * quantity : null;
    this.formGroup.controls.cost.setValue(cost);
    this.onCostChange.emit();
  }

  removeProduct() {
    this.onRemove.emit(this.index);
  }

  previewProduct() {
    this.productViewerModal.open(firstValue(this.formGroup.controls.productId.value) || '');
  }

  previewVariant() {
    const productId = firstValue(this.formGroup.controls.productId.value) || '';
    this.productVariantViewerModal.open(productId, firstValue(this.formGroup.controls.productVariantId.value) || '');
  }

}
