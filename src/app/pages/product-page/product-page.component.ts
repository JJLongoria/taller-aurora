import { Component, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { DetailPage } from 'src/app/base/detail-page/detail-page';
import { DialogMode } from 'src/app/base/modal/modal.component';
import { ColumnDefinition, RowActionEvent } from 'src/app/components/datatable/datatable.component';
import { ImageViewerModalComponent } from 'src/app/components/image-viewer-modal/image-viewer-modal.component';
import { AddProductionModalComponent } from 'src/app/components/add-production-modal/add-production-modal.component';
import { ProductVariantModalComponent } from 'src/app/components/product-variant-modal/product-variant-modal.component';
import { IpcService } from 'src/app/services/ipc.service';
import { NotificationService } from 'src/app/services/notification.service';
import { ProductService } from 'src/app/services/product.service';
import { formatMoneyRange } from 'src/libs/domain';
import { IProduct, IProductInput, IProductVariant } from 'src/libs/types/product.interface';
import { CoreUtils } from 'src/libs/utils/core.utils';
import { imageSrc } from 'src/libs/utils/image.utils';

@Component({
    selector: 'app-product-page',
    templateUrl: './product-page.component.html',
    styleUrls: ['./product-page.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ProductPageComponent extends DetailPage implements OnInit {

  @ViewChild('productVariantModal') private productVariantModal!: ProductVariantModalComponent;
  @ViewChild('imageViewerModal') private imageViewerModal!: ImageViewerModalComponent;
  @ViewChild('addProductionModal') private addProductionModal!: AddProductionModalComponent;
  product: IProductInput = {} as IProductInput;
  form = new FormGroup({
    id: new FormControl<string | null>(null),
    name: new FormControl<string | null>(null, [Validators.required]),
    description: new FormControl<string | null>(null),
  });
  /** Resumen de las variantes: «0,92 – 0,95 €». */
  costText = '';
  priceText = '';
  unitsProduced = 0;
  unitsSold = 0;
  tmpImg = '';
  imgPath = '';
  previewSrc = '';
  oldImgPath = '';
  productVariants: IProductVariant[] = [];
  columns: ColumnDefinition[] = [
    {
      name: 'name',
      label: 'Nombre',
      type: 'string',
      link: {
        href: '#',
        onClick: (row, index) => this.openVariant(this.productVariants[index], DialogMode.View),
      },
      subtitle: (row: IProductVariant) => row.description,
    },
    {
      name: 'cost',
      label: 'Te cuesta',
      type: 'money',
      transform: (row) => {
        return this.productService.calculateVariantCost(row);
      }
    },
    {
      name: 'suggestedPrice',
      label: 'PVP sugerido',
      type: 'money',
      transform: (row) => {
        return this.productService.calculateVariantPrice(row);
      }
    },
    {
      name: 'unitsProduced',
      label: 'Hechas',
      type: 'number',
    },
    {
      name: 'unitsSold',
      label: 'Vendidas',
      type: 'number',
    },
    {
      name: 'actions',
      label: '',
      type: 'action',
      rowActions: [
        { name: 'view', label: 'Ver', variant: 'light' },
        { name: 'edit', label: 'Editar', variant: 'light' },
        { name: 'delete', label: 'Eliminar', variant: 'danger' },
      ]
    }
  ];
  /**
   * Mirando la ficha, cada variante se ve y se apuntan sus piezas hechas o vendidas; se cambian
   * o eliminan después de pulsar «Editar».
   */
  readonly viewColumns = this.columns.map((column) => column.name === 'actions'
    ? {
      ...column,
      rowActions: [
        { name: 'view', label: 'Ver', variant: 'light' },
        { name: 'production', label: 'Apuntar hechas', variant: 'light' },
        { name: 'sale', label: 'Apuntar venta', variant: 'light' },
      ]
    } as ColumnDefinition
    : column);

  get title(): string {
    if (this.action === 'new') {
      return 'Nuevo producto';
    }
    return this.action === 'edit' ? 'Editar: ' + this.product.name : this.product.name || '';
  }

  constructor(
    private readonly productService: ProductService,
    private readonly notificationService: NotificationService,
    private readonly activatedRoute: ActivatedRoute,
    private readonly router: Router,
    private readonly ipcService: IpcService
  ) {
    super();
  }

  ngOnInit(): void {
    this.action = this.activatedRoute.snapshot.paramMap.get('action') || 'new';
    const id = this.activatedRoute.snapshot.paramMap.get('id');
    if (id) {
      this.product = this.productService.findById(id) || {} as IProductInput;
      this.productVariants = this.product.variants || [];
      this.mapProductToForm();
      this.updatePrices();
    }
  }

  async save(createNew: boolean) {
    if (!this.formIsReady()) {
      return;
    }
    this.mapFormToProduct();
    const product = this.product as IProduct;
    const saved = this.isNewAction ? await this.productService.addOne(product) : await this.productService.saveOne(product);
    if (!saved) {
      return; // no se ha guardado: ya se ha avisado y el formulario sigue como estaba
    }
    if (this.isEditAction && this.oldImgPath && this.imgPath !== this.oldImgPath) {
      this.ipcService.invoke('deleteImage', this.oldImgPath);
    }
    if (createNew) {
      // Un objeto nuevo: si se reutilizara, el siguiente guardado pisaría el producto recién creado (L7).
      this.product = {} as IProductInput;
      this.productVariants = [];
      this.imgPath = '';
      this.tmpImg = '';
      this.oldImgPath = '';
      this.previewSrc = '';
      this.form.reset();
      this.updatePrices();
    }
    this.afterSave('Producto guardado', `«${product.name}» está guardado.`, createNew);
  }

  protected override hasOtherChanges() {
    return !!this.tmpImg;
  }

  /** Al salir sin guardar, la foto nueva elegida sobra. */
  protected override discardChanges() {
    if (this.tmpImg) {
      this.ipcService.invoke('deleteImage', this.tmpImg);
    }
  }

  private mapProductToForm() {
    this.imgPath = this.product.image || '';
    this.oldImgPath = this.product.image;
    this.previewSrc = imageSrc(this.imgPath);
    this.form.patchValue({
      id: this.product.id,
      name: this.product.name,
      description: this.product.description,
    });
  }

  private mapFormToProduct() {
    this.product.name = this.form.value.name || '';
    this.product.description = this.form.value.description || '';
    this.product.variants = this.productVariants;
    this.product.image = this.imgPath;
  }

  async newProductVariant() {
    const result = await this.productVariantModal.open(DialogMode.New, undefined, this.product.id).catch(() => undefined);
    if (result?.saved) {
      await this.storeVariant(result.saved);
    }
  }

  handleRowAction(event: RowActionEvent) {
    const variant = this.productVariants[event.index];
    switch (event.action.name) {
      case 'view': this.openVariant(variant, DialogMode.View); break;
      case 'edit': this.openVariant(variant, DialogMode.Edit); break;
      case 'delete': this.deleteVariant(event.index); break;
      case 'production': this.addProduction(variant); break;
      case 'sale': this.addSale(variant); break;
    }
  }

  /** Ver o editar una variante, y lo que se pida desde su ficha cuando ya esté cerrada (U29). */
  async openVariant(variant: IProductVariant, mode: DialogMode) {
    const result = await this.productVariantModal.open(mode, variant, this.product.id).catch(() => undefined);
    if (result?.saved) {
      await this.storeVariant(result.saved, variant);
    } else if (result?.next === 'production') {
      await this.addProduction(variant);
    } else if (result?.next === 'sale') {
      this.addSale(variant);
    }
  }

  /** Guarda en el producto una variante nueva o cambiada. */
  private async storeVariant(variant: IProductVariant, before?: IProductVariant) {
    const previous = this.productVariants;
    const index = previous.findIndex((item) => item.id === variant.id);
    this.productVariants = index >= 0
      ? previous.map((item, i) => i === index ? variant : item)
      : [...previous, variant];
    this.product.variants = this.productVariants;
    // Un producto que aún no está guardado se guarda entero al pulsar «Guardar».
    if (this.product.id && !await this.productService.saveOne(this.product as IProduct)) {
      this.productVariants = previous;
      this.product.variants = previous;
      return;
    }
    if (before?.image && before.image !== variant.image) {
      this.ipcService.invoke('deleteImage', before.image);
    }
    this.updatePrices();
    this.notificationService.success({
      header: 'Variante guardada',
      message: `«${variant.name}» está guardada.`,
    });
  }

  /** Apuntar piezas hechas: descuenta los materiales y suma usos a las herramientas. */
  async addProduction(variant: IProductVariant) {
    const units = await this.addProductionModal.open(this.product.id || '', variant.id).catch(() => undefined);
    if (units) {
      // La producción cambia las variantes en su sitio: se vuelve a leer la lista.
      this.productVariants = [...(this.product.variants || [])];
      this.updatePrices();
    }
  }

  /** Apuntar una venta: la página de ventas, con el producto y la variante ya elegidos. */
  addSale(variant: IProductVariant) {
    this.router.navigate(['/sale', 'new'], { queryParams: { product: this.product.id, variant: variant.id } });
  }

  async deleteVariant(index: number) {
    const variant = this.productVariants[index];
    try {
      await this.notificationService.confirm({
        title: 'Eliminar variante',
        message: `¿Seguro que quieres eliminar la variante «${variant?.name}»?`,
        danger: true,
        acceptLabel: 'Sí, eliminar',
        cancelLabel: 'Cancelar',
      });
    } catch {
      return; // ha pulsado «Cancelar»
    }
    const before = this.productVariants;
    this.productVariants = this.productVariants.filter((_, i) => i !== index);
    this.product.variants = this.productVariants;
    // Un producto que aún no está guardado se guarda entero al pulsar «Guardar».
    if (this.product.id && !await this.productService.saveOne(this.product as IProduct)) {
      this.productVariants = before;
      this.product.variants = before;
      return;
    }
    this.updatePrices();
    this.notificationService.success({
      header: 'Variante eliminada',
      message: `Se ha eliminado la variante «${variant?.name}».`,
    });
  }

  /** Coste y PVP sugerido de las variantes (de la más barata a la más cara) y piezas hechas y vendidas. */
  private updatePrices() {
    const pricing = this.productVariants.map((variant) => ({
      cost: this.productService.calculateVariantCost(variant),
      price: this.productService.calculateVariantPrice(variant),
    }));
    this.costText = formatMoneyRange(pricing.map((p) => p.cost));
    this.priceText = formatMoneyRange(pricing.map((p) => p.price));
    this.unitsProduced = this.productVariants.reduce((sum, variant) => sum + (variant.unitsProduced || 0), 0);
    this.unitsSold = this.productVariants.reduce((sum, variant) => sum + (variant.unitsSold || 0), 0);
  }

  edit() {
    this.action = 'edit';
  }

  clickOnImage() {
    if (this.isEditAction || this.isNewAction) {
      this.ipcService.invoke<string | undefined>('selectImage').then((filePath) => {
        if (filePath) {
          this.ipcService.invoke('deleteImage', this.tmpImg).then(() => {
            this.tmpImg = filePath;
            this.imgPath = filePath;
            this.previewSrc = imageSrc(this.imgPath);
          }).catch((error) => {
            console.error(error);
          });
        }
      }).catch((error) => {
        console.error(error);
      });
    } else {
      if(!this.imgPath){
        return;
      }
      this.imageViewerModal.open(this.previewSrc);
    }
  }

}
