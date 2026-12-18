import { Component, OnInit, ViewChild } from '@angular/core';
import { FormArray, FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { SurfaceCalculatorComponent } from 'src/app/components/surface-calculator/surface-calculator.component';
import { SelectItem } from 'src/app/inputs/select-input/select-input.component';
import { MaterialService } from 'src/app/services/material.service';
import { NotificationService } from 'src/app/services/notification.service';
import { OperationsService } from 'src/app/services/operations.service';
import { PurchaseService } from 'src/app/services/purchase.service';
import { firstValue, isPerUnitPurchase, normalizePurchaseMode, PurchaseProblem, purchaseUnitPrice, validatePurchase } from 'src/libs/domain';
import { IPurchase, IPurchaseInput } from 'src/libs/types/purchase.interface';
import { SCALES, getPurchasePriceCalculation, PURCHASE_PRICE_CALCULATION } from 'src/libs/utils/constants.utils';
import { CoreUtils } from 'src/libs/utils/core.utils';

@Component({
  selector: 'app-purchase-page',
  templateUrl: './purchase-page.component.html',
  styleUrls: ['./purchase-page.component.css']
})
export class PurchasePageComponent implements OnInit {

  @ViewChild('surfaceCalculatorModal') private surfaceCalculatorModal!: SurfaceCalculatorComponent
  action: string = 'new';
  purchase: IPurchaseInput = {} as IPurchaseInput;
  oldPurchase: IPurchaseInput = {} as IPurchaseInput;
  form = new FormGroup({
    id: new FormControl<string | null>(null),
    description: new FormControl<string | null>(null),
    sellerName: new FormControl<string | null>(null, [Validators.required]),
    sellerUrl: new FormControl<string | null>(null, [Validators.required]),
    materialIds: new FormArray([
      new FormGroup({
        materialId: new FormControl<string | null>(null, [Validators.required]),
      })
    ]),
    scale: new FormControl<string | string[] | null>(null),
    quantity: new FormControl<number | null>(null, [Validators.required, Validators.min(0.001)]),
    units: new FormControl<number | null>(null),
    totalPrice: new FormControl<number | null>(null, [Validators.required, Validators.min(0.001)]),
    relativePrice: new FormControl<number | null>(0),
    priceCalculation: new FormControl<'g' | 'g/u' | 'l' | 'l/u' | 'u' | 'm' | 'm/u' | 'm2' | 'm2/u' | ['g' | 'g/u' | 'l' | 'l/u' | 'u' | 'm' | 'm/u' | 'm2' | 'm2/u'] | null>('g', [Validators.required]),
    date: new FormControl<Date | null>(new Date(), [Validators.required]),
    notUpdateMaterialsPrice: new FormControl<boolean | null>(false),
    notUpdateMaterialsQuantity: new FormControl<boolean | null>(false),
  });
  priceCalculationOptions: SelectItem[] = getPurchasePriceCalculation();
  scaleOptions?: SelectItem[];
  showUnits = false;
  quantityLabel = 'Cantidad';
  materialsLabel = 'Material';
  multiMaterial = false;
  scale: any;
  relativePrice: number | null = null;
  unitPrice: string | null = null;
  priceCalculation?: string | 'g' | 'l' | 'u' | 'm' | 'm2' | null = null;
  calculateSurface = false;
  get title(): string {
    if (this.action === 'new') {
      return 'Nueva Compra';
    }
    if (this.action === 'edit') {
      return 'Editar Compra: ' + this.purchase.name;
    }
    return 'Detalles de la Compra: ' + this.purchase.name;
  }

  get isViewAction() {
    return this.action === 'view';
  }

  get isEditAction() {
    return this.action === 'edit';
  }

  get isNewAction() {
    return this.action === 'new';
  }

  constructor(
    public readonly materialService: MaterialService,
    private readonly purchaseService: PurchaseService,
    private readonly operationsService: OperationsService,
    private readonly notificationService: NotificationService,
    private readonly activatedRoute: ActivatedRoute
  ) {

  }

  ngOnInit(): void {
    this.action = this.activatedRoute.snapshot.paramMap.get('action') || 'new';
    const id = this.activatedRoute.snapshot.paramMap.get('id');
    const scale = SCALES.g;
    this.scale = scale;
    this.showUnits = false;
    this.scaleOptions = Object.entries<any>(scale).map(([key, value]) => ({ value: key, label: value.label }));
    if (id) {
      // Se trabaja sobre una copia: si no se guarda (o no pasa las comprobaciones), la lista no cambia.
      const found = this.purchaseService.findById(id);
      this.purchase = found ? CoreUtils.clone(found) : {} as IPurchaseInput;
      this.mapPurchaseToForm();
    }
    this.calculateRelativePrice();
    this.form.controls.priceCalculation.valueChanges.subscribe((value) => {
      try {
        const mode = normalizePurchaseMode(value as string | string[] | null);
        if (mode) {
          this.showUnits = isPerUnitPurchase(mode);
          this.multiMaterial = this.showUnits;
          const val = mode.replace('/u', '');
          this.calculateSurface = val === 'm2';
          const scale = SCALES[val as keyof typeof SCALES];
          this.materialsLabel = this.multiMaterial ? `Materiales (${this.form.value.materialIds?.length || 0})` : 'Material';
          if(this.showUnits){
            this.form.controls.units.setValidators([Validators.required, Validators.min(1)]);
          } else {
            this.form.controls.units.clearValidators();
          }
          if (scale) {
            this.scale = scale;
            this.scaleOptions = Object.entries<any>(scale).map(([key, value]) => ({ value: key, label: value.label }));
            this.form.controls.scale.addValidators([Validators.required]);
          } else {
            this.scale = undefined;
            this.scaleOptions = undefined;
            this.form.controls.scale.clearValidators();
          }
          this.quantityLabel = 'Cantidad';
          this.form.controls.scale.setValue(null, { emitEvent: false });
          this.form.controls.quantity.setValue(null, { emitEvent: false });
          this.form.controls.units.setValue(null, { emitEvent: false });
        }
        this.calculateRelativePrice();
      } catch (error) {
        console.log(error);
      }
    });
    this.form.controls.scale.valueChanges.subscribe((value) => {
      const selected = firstValue(value);
      if (selected) {
        const scale = this.scale?.[selected];
        this.quantityLabel = scale?.label || 'Cantidad';
      } else {
        this.quantityLabel = 'Cantidad';
        this.form.controls.quantity.setValue(null);
        this.form.controls.units.setValue(null);
      }
      this.calculateRelativePrice();
    });
    this.form.controls.totalPrice.valueChanges.subscribe((value) => {
      this.calculateRelativePrice();
    });
    this.form.controls.quantity.valueChanges.subscribe((value) => {
      this.calculateRelativePrice();
    });
    this.form.controls.units.valueChanges.subscribe((value) => {
      this.calculateRelativePrice();
    });
    this.preselectMaterial(this.activatedRoute.snapshot.queryParamMap.get('material'));
  }

  /** Al llegar desde la ficha de un material («Registrar compra»), la compra ya lleva ese material. */
  private preselectMaterial(materialId: string | null) {
    const material = materialId && this.isNewAction ? this.materialService.findById(materialId) : undefined;
    if (!material) {
      return;
    }
    this.form.controls.priceCalculation.setValue([material.priceCalculation]);
    this.form.controls.materialIds.at(0)?.controls.materialId.setValue(material.id);
  }

  async save(createNew: boolean) {
    this.mapFormToPurchase();
    const problems = validatePurchase(this.purchase, this.materialService.getAll());
    if (problems.length > 0) {
      this.notificationService.error({
        header: 'Revisa la compra',
        message: this.problemMessage(problems[0]),
      });
      return;
    }
    if (!await this.operationsService.savePurchase(this.purchase as IPurchase, this.isEditAction ? this.oldPurchase as IPurchase : undefined)) {
      return; // no se ha guardado: ya se ha avisado y el formulario sigue como estaba
    }
    if (createNew) {
      this.form.reset({ priceCalculation: 'g', date: new Date() } as any);
      this.purchase = {} as IPurchaseInput;
      this.oldPurchase = {} as IPurchaseInput;
      this.action = 'new';
    } else {
      window.history.back();
    }
  }

  private problemMessage(problem: PurchaseProblem): string {
    const names = (ids: string[]) => ids.map((id) => `«${this.materialService.findById(id)?.name ?? 'material borrado'}»`).join(', ');
    switch (problem.code) {
      case 'no-materials':
        return 'Elige el material que has comprado.';
      case 'units-mismatch':
        return `Has puesto ${problem.units} unidades pero hay ${problem.materials} materiales. Tiene que haber un material por cada unidad: añade o quita los que falten.`;
      case 'duplicate-material':
        return `Has elegido ${names(problem.materialIds)} más de una vez. Deja solo uno.`;
      case 'unknown-material':
        return 'Uno de los materiales ya no existe. Quítalo de la compra y elige otro.';
      case 'unit-mismatch':
        return `${names(problem.materialIds)} no se mide igual que esta compra. Elige en «Precio por» la misma unidad que tiene el material (gramos, litros, unidades, metros...).`;
    }
  }

  private mapPurchaseToForm() {
    this.form.controls.materialIds.clear();
    for (const materialId of this.purchase.materialIds) {
      this.form.controls.materialIds.push(new FormGroup({
        materialId: new FormControl<string | null>(null, [Validators.required]),
      }));
    }
    // Las compras antiguas pueden tener el modo con la clave al revés («u/m» → «m/u», L2).
    this.purchase.priceCalculation = normalizePurchaseMode(this.purchase.priceCalculation) ?? 'g';
    this.oldPurchase = CoreUtils.clone(this.purchase);
    this.showUnits = isPerUnitPurchase(this.purchase.priceCalculation);
    this.multiMaterial = this.showUnits;
    this.materialsLabel = this.multiMaterial ? `Materiales (${this.form.value.materialIds?.length || 0})` : 'Material';
    this.priceCalculation = this.purchase.priceCalculation.replace('/u', '');
    this.scale = SCALES[this.priceCalculation];
    this.scaleOptions = Object.entries<any>(this.scale).map(([key, value]) => ({ value: key, label: value.label }));
    this.form.patchValue({
      id: this.purchase.id || null,
      description: this.purchase.description || null,
      sellerName: this.purchase.seller.name,
      sellerUrl: this.purchase.seller.url,
      materialIds: this.purchase.materialIds.map((materialId) => {
        return { materialId: materialId }
      }),
      quantity: this.purchase.quantity,
      totalPrice: this.purchase.totalPrice,
      relativePrice: this.purchase.relativePrice,
      priceCalculation: this.purchase.priceCalculation,
      date: this.purchase.date,
      units: this.purchase.units || null,
      notUpdateMaterialsPrice: !this.purchase.updateMaterialsPrice,
      // Las compras antiguas no guardaban esta marca y no sumaron stock: se ven marcadas como «no actualizar».
      notUpdateMaterialsQuantity: !this.purchase.updateMaterialsQuantity,
      scale: this.purchase.scale,
    });
    this.form.controls.priceCalculation.setValue([this.purchase.priceCalculation]);
    this.form.controls.scale.setValue([this.purchase.scale]);
  }

  private mapFormToPurchase() {
    this.purchase.description = this.form.get('description')?.value || '';
    this.purchase.seller = {
      name: this.form.get('sellerName')?.value || '',
      url: this.form.get('sellerUrl')?.value || '',
    };
    this.purchase.materialIds = this.form.value.materialIds?.map((group) => Array.isArray(group.materialId) ? group.materialId[0] : group.materialId) || [];
    this.purchase.quantity = this.form.get('quantity')?.value || 0;
    this.purchase.totalPrice = this.form.get('totalPrice')?.value || 0;
    this.purchase.relativePrice = this.form.get('relativePrice')?.value || 0;
    this.purchase.priceCalculation = Array.isArray(this.form.value.priceCalculation) ? this.form.value.priceCalculation[0] : this.form.value.priceCalculation || 'g';
    this.purchase.date = this.form.get('date')?.value || new Date();
    this.purchase.units = this.form.get('units')?.value || 0;
    this.purchase.updateMaterialsPrice = !this.form.get('notUpdateMaterialsPrice')?.value;
    this.purchase.updateMaterialsQuantity = !this.form.get('notUpdateMaterialsQuantity')?.value;
    this.purchase.scale = Array.isArray(this.form.value.scale) ? this.form.value.scale[0] : this.form.value.scale || '';
  }

  cancel() {
    this.form.reset();
    window.history.back();
  }

  private calculateRelativePrice() {
    const priceCalculation = normalizePurchaseMode(this.form.controls.priceCalculation.value as string | string[] | null);
    this.priceCalculation = priceCalculation?.replace('/u', '') ?? '';
    this.unitPrice = priceCalculation ? PURCHASE_PRICE_CALCULATION[priceCalculation]?.material : null;
    const price = purchaseUnitPrice({
      priceCalculation,
      scale: firstValue(this.form.controls.scale.value) ?? '',
      quantity: this.form.controls.quantity.value ?? 0,
      units: this.form.controls.units.value,
      totalPrice: this.form.controls.totalPrice.value ?? 0,
      materialIds: this.form.controls.materialIds.controls.map((group) => firstValue(group.controls.materialId.value as string | string[] | null) ?? ''),
    });
    this.relativePrice = price > 0 ? price : null;
    this.form.controls.relativePrice.setValue(this.relativePrice);
  }

  async openSurfaceCalculator() {
    try {
      const result = await this.surfaceCalculatorModal.open(this.quantityLabel?.replace(/cuadrados/i, '')?.trim());
      this.form.controls.quantity.setValue(result);
    } catch (error) {

    }
  }

  addMaterial() {
    this.form.controls.materialIds.push(new FormGroup({
      materialId: new FormControl<string | null>(null, [Validators.required]),
    }));
    this.materialsLabel = this.multiMaterial ? `Materiales (${this.form.value.materialIds?.length || 0})` : 'Material';
  }

  removeMaterial(index: number) {
    this.form.controls.materialIds.removeAt(index);
    this.materialsLabel = this.multiMaterial ? `Materiales (${this.form.value.materialIds?.length || 0})` : 'Material';
  }

  edit() {
    this.action = 'edit';
  }

}
