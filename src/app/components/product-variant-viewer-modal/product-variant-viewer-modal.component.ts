import { Component, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { DialogMode, DialogSize, ModalComponent } from 'src/app/base/modal/modal.component';
import { ProductService } from 'src/app/services/product.service';
import { IProduct, IProductVariant } from 'src/libs/types/product.interface';
import { imageSrc } from 'src/libs/utils/image.utils';

@Component({
    selector: 'app-product-variant-viewer-modal',
    templateUrl: './product-variant-viewer-modal.component.html',
    styleUrls: ['./product-variant-viewer-modal.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ProductVariantViewerModalComponent implements OnInit {
  @ViewChild('modal') private modal!: ModalComponent;
  mode: DialogMode = DialogMode.View;
  product: IProduct = {} as IProduct;
  variant: IProductVariant = {} as IProductVariant;
  get title(): string {
    return 'Variante: ' + (this.variant?.name || '');
  }

  form = new FormGroup({
    name: new FormControl<string | null>(null),
    description: new FormControl<string | null>(null),
  });
  previewImg = '';
  constructor(
    private readonly productService: ProductService
  ) { }

  ngOnInit(): void {
  }

  cancel() {
    this.form.reset();
    this.modal.dismiss();
  }

  async open(productId: string, variantId: string) {
    this.form.reset();
    this.product = this.productService.findById(productId || '');
    this.variant = this.product.variants.find((v) => { return v.id === variantId }) as IProductVariant;
    this.mapVariantToForm();
    // Solo se mira: cerrarlo no es un error.
    return this.modal?.open(this.mode, {
      centered: true,
      size: DialogSize.xl,
    })?.catch(() => undefined);
  }

  mapVariantToForm() {
    this.previewImg = imageSrc(this.variant.image);
    this.form.controls.name.setValue(this.variant.name || '');
    this.form.controls.description.setValue(this.variant.description || '');
  }


}
