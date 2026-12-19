import { Component, EventEmitter, Input, OnInit, Output, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { ProductService } from 'src/app/services/product.service';
import { IProduct, IProductVariant } from 'src/libs/types/product.interface';
import { firstValue, formatMoney } from 'src/libs/domain';
import { saleLineProfit, saleUnitPrice } from 'src/libs/domain/sales';
import { ProductVariantViewerModalComponent } from '../product-variant-viewer-modal/product-variant-viewer-modal.component';
import { ProductViewerModalComponent } from '../product-viewer-modal/product-viewer-modal.component';

@Component({
    selector: 'app-product-sale-selector',
    templateUrl: './product-sale-selector.component.html',
    styleUrls: ['./product-sale-selector.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ProductSaleSelectorComponent implements OnInit {

  @ViewChild('productViewerModal') private productViewerModal!: ProductViewerModalComponent;
  @ViewChild('productVariantViewerModal') private productVariantViewerModal!: ProductVariantViewerModalComponent;
  @Output() onRemove: EventEmitter<number> = new EventEmitter<number>();
  @Output() onChange: EventEmitter<any> = new EventEmitter<any>();
  @Input() isViewAction: boolean = false;
  @Input() isEditAction: boolean = false;
  @Input() isNewAction: boolean = true;
  @Input() index = 0;
  @Input() formGroup = new FormGroup({
    product: new FormControl<string | string[] | null>(null, [Validators.required]),
    productVariant: new FormControl<string | string[] | null>(null, [Validators.required]),
    units: new FormControl<number | null>(null, [Validators.required, Validators.min(1)]),
    price: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
    unitPrice: new FormControl<number | null>(null),
    profit: new FormControl<number | null>(null),
  });
  /** Se puede quitar la línea (no si es la única). */
  @Input() canRemove = true;
  productVariants: IProductVariant[] = [];
  product?: IProduct;
  variant?: IProductVariant;
  /** PVP sugerido de una pieza de la variante elegida, como orientación. */
  suggestedPrice = 0;
  readonly money = (value: number | null | undefined) => formatMoney(value ?? 0);

  constructor(
    public readonly productService: ProductService
  ) { }

  ngOnInit(): void {
    this.formGroup.controls.product.valueChanges.subscribe(() => {
      this.loadProduct();
      // La variante elegida era de otro producto: hay que elegirla otra vez.
      const variantId = firstValue(this.formGroup.controls.productVariant.value);
      if (variantId && !this.productVariants.some((variant) => variant.id === variantId)) {
        this.formGroup.controls.productVariant.setValue(null);
      }
    });
    this.formGroup.controls.productVariant.valueChanges.subscribe(() => {
      this.loadVariant();
      // Al cambiar de variante cambia su coste: recalcular el beneficio.
      this.calculatePriceAndProfit();
    });
    this.formGroup.controls.units.valueChanges.subscribe((value) => {
      this.calculatePriceAndProfit(value || 0, this.formGroup.controls.price.value || 0);
    });
    this.formGroup.controls.price.valueChanges.subscribe((value) => {
      this.calculatePriceAndProfit(this.formGroup.controls.units.value || 0, value || 0);
    });
    this.loadProduct();
    this.loadVariant();
    this.calculatePriceAndProfit();
  }

  private loadProduct() {
    this.product = this.productService.findById(firstValue(this.formGroup.controls.product.value) || '');
    this.productVariants = this.product?.variants || [];
  }

  private loadVariant() {
    const variantId = firstValue(this.formGroup.controls.productVariant.value);
    this.variant = variantId && this.product ? this.product.variants?.find(v => v.id === variantId) : undefined;
    this.suggestedPrice = this.variant ? this.productService.calculateVariantPrice(this.variant) : 0;
  }

  calculatePriceAndProfit(units?: number, price?: number) {
    if (!this.variant) {
      return;
    }
    const unitsTmp = units ?? this.formGroup.controls.units.value ?? 0;
    const priceTmp = price ?? this.formGroup.controls.price.value ?? 0;
    this.formGroup.controls.unitPrice.setValue(saleUnitPrice(priceTmp, unitsTmp));
    const estimatedCost = this.productService.calculateVariantEstimatedCost(this.variant);
    this.formGroup.controls.profit.setValue(saleLineProfit(priceTmp, unitsTmp, estimatedCost));
    this.onChange.emit();
  }

  removeProduct() {
    this.onRemove.emit(this.index);
  }

  previewProduct() {
    this.productViewerModal.open(firstValue(this.formGroup.controls.product.value) || '');
  }

  previewVariant() {
    const productId = firstValue(this.formGroup.controls.product.value) || '';
    this.productVariantViewerModal.open(productId, firstValue(this.formGroup.controls.productVariant.value) || '');
  }

}
