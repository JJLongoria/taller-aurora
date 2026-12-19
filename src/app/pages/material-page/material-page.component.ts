import { Component, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { DetailPage } from 'src/app/base/detail-page/detail-page';
import { DialogMode } from 'src/app/base/modal/modal.component';
import { CategoryModalComponent } from 'src/app/components/category-modal/category-modal.component';
import { ColumnDefinition } from 'src/app/components/datatable/datatable.component';
import { ImageViewerModalComponent } from 'src/app/components/image-viewer-modal/image-viewer-modal.component';
import { SelectItem } from 'src/app/inputs/select-input/select-input.component';
import { CategoryService } from 'src/app/services/category.service';
import { IpcService } from 'src/app/services/ipc.service';
import { MaterialService } from 'src/app/services/material.service';
import { PurchaseService } from 'src/app/services/purchase.service';
import { StockMovementService } from 'src/app/services/stock-movement.service';
import { describeStockMovement, formatStockDelta, StockMovement } from 'src/libs/domain/stock-movements';
import { firstValue } from 'src/libs/domain/numbers';
import { formatPurchaseQuantity, initialUnitPrice, materialPriceRange } from 'src/libs/domain/purchases';
import { formatPriceRange, formatQuantity, formatUnitPrice, MaterialUnit, UNIT_NAMES } from 'src/libs/domain/units';
import { IMaterial, IMaterialInput } from 'src/libs/types/material.interface';
import { IPurchase } from 'src/libs/types/purchase.interface';
import { CoreUtils } from 'src/libs/utils/core.utils';
import { imageSrc } from 'src/libs/utils/image.utils';

@Component({
    selector: 'app-material-page',
    templateUrl: './material-page.component.html',
    styleUrls: ['./material-page.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class MaterialPageComponent extends DetailPage implements OnInit {

  @ViewChild('categoryModal') private categoryModal!: CategoryModalComponent;
  @ViewChild('imageViewerModal') private imageViewerModal!: ImageViewerModalComponent;
  form = new FormGroup({
    id: new FormControl<string | null>(null),
    code: new FormControl<string | null>(null),
    name: new FormControl<string | null>(null, [Validators.required]),
    description: new FormControl<string | null>(null),
    lowPrice: new FormControl<number | null>(null),
    highPrice: new FormControl<number | null>(null),
    /** Precio inicial de un material sin compras (U23): «te costó 49 € por 1.640 g». */
    refPrice: new FormControl<number | null>(null, [Validators.min(0)]),
    refAmount: new FormControl<number | null>(null, [Validators.min(0.000001)]),
    priceCalculation: new FormControl<'g' | 'l' | 'u' | 'm' | 'm2' | ['g' | 'l' | 'u' | 'm' | 'm2'] | null>('g', [Validators.required]),
    image: new FormControl<string | null>(null),
    qr: new FormControl<string | null>(null),
    category: new FormControl<string[] | null>(null),
    quantity: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
    location: new FormControl<string | null>(null),
    minThreshold: new FormControl<number | null>(null, [Validators.min(0)]),
    obsolete: new FormControl<boolean | null>(null),
  });
  material: IMaterialInput = {} as IMaterialInput;
  priceCalculationOptions: SelectItem[] = [
    { value: 'g', label: 'Gramos' },
    { value: 'l', label: 'Litros' },
    { value: 'u', label: 'Unidades' },
    { value: 'm', label: 'Metros' },
    { value: 'm2', label: 'Metros cuadrados' },
  ];
  loadingCategories = false;
  loadingPurchases = false;
  columns: ColumnDefinition[] = [
    {
      name: 'date',
      label: 'Fecha',
      type: 'date',
    },
    {
      name: 'name',
      label: 'Nº',
      type: 'string',
      link: {
        href: '/purchase/view/:id',
        params: {
          id: 'id',
        },
      },
      subtitle: (row: IPurchase) => row.description,
    },
    {
      name: 'seller',
      label: 'Tienda',
      type: 'string',
      transform: (row: IPurchase) => row.seller?.name || '',
    },
    {
      name: 'quantity',
      label: 'Cantidad',
      type: 'string',
      transform: (row: IPurchase) => formatPurchaseQuantity(row),
    },
    {
      name: 'totalPrice',
      label: 'Total',
      type: 'money',
    },
  ];


  get title(): string {
    if (this.action === 'new') {
      return 'Nuevo material';
    }
    if (this.action === 'edit') {
      return 'Editar: ' + this.material.name;
    }
    return this.material.name;
  }

  /** La unidad elegida en el formulario. */
  get unit(): MaterialUnit {
    return (firstValue(this.form.controls.priceCalculation.value) || 'g') as MaterialUnit;
  }

  get unitPlural(): string {
    return UNIT_NAMES[this.unit]?.plural ?? '';
  }

  /** El precio viene de compras apuntadas: entonces no se escribe a mano. */
  get hasPurchasePrices(): boolean {
    return !!this.material.id && !!materialPriceRange(this.material.id, this.purchaseService.getAll());
  }

  get priceText(): string {
    const text = formatPriceRange(this.material.lowPrice, this.material.highPrice, this.material.priceCalculation);
    return text === 'Sin precio' ? 'todavía sin precio' : text;
  }

  /** «Te sale a 29,88 €/kg» mientras escribe el precio inicial. */
  get refPriceText(): string {
    const price = initialUnitPrice(this.form.controls.refPrice.value, this.form.controls.refAmount.value);
    return price === undefined ? '' : formatUnitPrice(price, this.unit);
  }

  /** Las compras de este material, de la más reciente a la más antigua. */
  get purchases() {
    return this.purchaseService.getAll()
      .filter(p => this.material.id && p.materialIds?.includes(this.material.id))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }
  tmpImg = '';
  imgPath = '';
  previewSrc = '';
  oldImgPath = '';
  /** Los últimos movimientos del almacén de este material, del más reciente al más antiguo. */
  movements: StockMovement[] = [];
  readonly describeMovement = describeStockMovement;

  constructor(
    public readonly categoryService: CategoryService,
    public readonly purchaseService: PurchaseService,
    private readonly materialService: MaterialService,
    private readonly activatedRoute: ActivatedRoute,
    private readonly router: Router,
    private readonly ipcService: IpcService,
    private readonly stockMovementService: StockMovementService,
  ) {
    super();
  }

  ngOnInit(): void {
    this.action = this.activatedRoute.snapshot.paramMap.get('action') || 'new';
    const id = this.activatedRoute.snapshot.paramMap.get('id');
    if (id) {
      const found = this.materialService.findById(id);
      this.material = found ? CoreUtils.clone(found) : {} as IMaterialInput;
      this.mapMaterialToForm();
      this.loadMovements(id);
    }
  }

  private async loadMovements(materialId: string) {
    try {
      this.movements = (await this.stockMovementService.forMaterial(materialId)).slice(0, 30);
    } catch (error) {
      console.error(error);
      this.movements = [];
    }
  }

  movementDate(movement: StockMovement): string {
    return new Date(movement.date).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
  }

  movementDelta(movement: StockMovement): string {
    return formatStockDelta(movement.delta, this.material.priceCalculation);
  }

  movementQuantity(movement: StockMovement): string {
    return formatQuantity(movement.quantity, this.material.priceCalculation);
  }

  async save(createNew: boolean) {
    if (!this.formIsReady()) {
      return;
    }
    this.mapFormToMaterial();
    const material = this.material as IMaterial;
    const saved = this.isNewAction ? await this.materialService.addOne(material) : await this.materialService.saveOne(material);
    if (!saved) {
      return; // no se ha guardado: ya se ha avisado y el formulario sigue como estaba
    }
    if (this.isEditAction && this.imgPath !== this.oldImgPath) {
      this.ipcService.invoke('deleteImage', this.oldImgPath);
    }
    if (createNew) {
      // Un objeto nuevo: si se reutilizara, el siguiente guardado pisaría el material recién creado (L7).
      this.material = {} as IMaterialInput;
      this.imgPath = '';
      this.tmpImg = '';
      this.oldImgPath = '';
      this.previewSrc = '';
      this.form.reset({ priceCalculation: ['g'] } as any);
    }
    this.afterSave('Material guardado', `«${material.name}» está guardado.`, createNew);
  }

  private mapMaterialToForm() {
    this.imgPath = this.material.image || '';
    this.oldImgPath = this.imgPath;
    this.previewSrc = imageSrc(this.imgPath);
    this.form.patchValue({
      id: this.material.id,
      code: this.material.code,
      name: this.material.name,
      description: this.material.description,
      lowPrice: this.material.lowPrice,
      highPrice: this.material.highPrice,
      priceCalculation: [this.material.priceCalculation],
      image: this.material.image,
      qr: this.material.qr,
      category: this.material.categoryIds,
      quantity: this.material.quantity,
      location: this.material.location,
      minThreshold: this.material.minThreshold ?? null,
      obsolete: this.material.obsolete,
    });
  }

  private mapFormToMaterial() {
    this.material.code = this.form.get('code')?.value || '';
    this.material.name = this.form.get('name')?.value || '';
    this.material.description = this.form.get('description')?.value || undefined;
    this.material.lowPrice = this.material.lowPrice || 0;
    this.material.highPrice = this.material.highPrice || 0;
    // Precio inicial escrito a mano: solo si no hay compras de las que sacarlo (U23).
    const initialPrice = this.hasPurchasePrices ? undefined : initialUnitPrice(this.form.controls.refPrice.value, this.form.controls.refAmount.value);
    if (initialPrice !== undefined) {
      this.material.lowPrice = initialPrice;
      this.material.highPrice = initialPrice;
    }
    this.material.priceCalculation = this.unit;
    this.material.image = this.imgPath;
    this.material.qr = this.form.get('qr')?.value || undefined;
    this.material.categoryIds = this.form.get('category')?.value || [];
    this.material.quantity = this.form.get('quantity')?.value || 0;
    this.material.location = this.form.get('location')?.value || undefined;
    this.material.minThreshold = this.form.get('minThreshold')?.value || 0;
    this.material.obsolete = this.form.get('obsolete')?.value || false;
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

  async newCategory() {
    try {
      this.loadingCategories = true;
      await this.categoryModal.open(DialogMode.New);
    } catch {
      // Cerró la ventana sin guardar.
    }
    this.loadingCategories = false;
  }

  newPurchase() {
    this.router.navigate(['/purchase', 'new'], { queryParams: { material: this.material.id } });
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
      if (!this.imgPath) {
        return;
      }
      this.imageViewerModal.open(this.previewSrc);
    }
  }

}
