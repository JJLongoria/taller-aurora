import { Component, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormArray, FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { DetailPage } from 'src/app/base/detail-page/detail-page';
import { SurfaceCalculatorComponent } from 'src/app/components/surface-calculator/surface-calculator.component';
import { SelectItem } from 'src/app/inputs/select-input/select-input.component';
import { MaterialService } from 'src/app/services/material.service';
import { OperationsService } from 'src/app/services/operations.service';
import { PurchaseService } from 'src/app/services/purchase.service';
import {
  COMMON_SCALES, firstValue, formatUnitPrice, fromDateInputValue, MaterialUnit, materialUnitOfPurchase, normalizePurchaseMode,
  PurchaseProblem, purchaseModeFor, purchaseUnitPrice, SCALES, toDateInputValue, UNIT_NAMES, validatePurchase,
} from 'src/libs/domain';
import { IPurchase, IPurchaseInput } from 'src/libs/types/purchase.interface';
import { CoreUtils } from 'src/libs/utils/core.utils';

/** Escala de cada unidad que se propone al empezar (gramos, litros...). */
const BASE_SCALE: Readonly<Record<MaterialUnit, string>> = { g: 'g', l: 'l', u: '', m: 'm', m2: 'm2' };

function materialRow(materialId: string | null = null) {
  return new FormGroup({
    materialId: new FormControl<string | string[] | null>(materialId, [Validators.required]),
  });
}

@Component({
    selector: 'app-purchase-page',
    templateUrl: './purchase-page.component.html',
    styleUrls: ['./purchase-page.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class PurchasePageComponent extends DetailPage implements OnInit {

  @ViewChild('surfaceCalculatorModal') private surfaceCalculatorModal!: SurfaceCalculatorComponent;
  purchase: IPurchaseInput = {} as IPurchaseInput;
  oldPurchase: IPurchaseInput = {} as IPurchaseInput;
  form = new FormGroup({
    id: new FormControl<string | null>(null),
    materialIds: new FormArray([materialRow()]),
    quantity: new FormControl<number | null>(null, [Validators.required, Validators.min(0.000001)]),
    scale: new FormControl<string | string[] | null>(null),
    totalPrice: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
    date: new FormControl<string | null>(toDateInputValue(new Date()), [Validators.required]),
    sellerName: new FormControl<string | null>(null),
    sellerUrl: new FormControl<string | null>(null),
    description: new FormControl<string | null>(null),
    updateMaterialsQuantity: new FormControl<boolean | null>(true),
    updateMaterialsPrice: new FormControl<boolean | null>(true),
  });
  /** Cómo se mide lo comprado: la unidad del material elegido (o la de la compra, si es antigua). */
  unit?: MaterialUnit;
  scaleOptions: SelectItem[] = [];
  unitPriceText = '';

  get title(): string {
    if (this.action === 'new') {
      return 'Nueva compra';
    }
    return this.action === 'edit' ? 'Editar la compra ' + this.purchase.name : 'Compra ' + this.purchase.name;
  }

  /** «Cantidad» o, en un pack, «Cantidad de cada uno». En unidades, «Cuántas unidades». */
  get quantityLabel(): string {
    if (this.unit === 'u') {
      return 'Cuántas unidades';
    }
    return this.form.controls.materialIds.length > 1 ? 'Cantidad de cada uno' : 'Cantidad';
  }

  constructor(
    public readonly materialService: MaterialService,
    private readonly purchaseService: PurchaseService,
    private readonly operationsService: OperationsService,
    private readonly activatedRoute: ActivatedRoute
  ) {
    super();
  }

  ngOnInit(): void {
    this.action = this.activatedRoute.snapshot.paramMap.get('action') || 'new';
    const id = this.activatedRoute.snapshot.paramMap.get('id');
    if (id) {
      // Se trabaja sobre una copia: si no se guarda (o no pasa las comprobaciones), la lista no cambia.
      const found = this.purchaseService.findById(id);
      this.purchase = found ? CoreUtils.clone(found) : {} as IPurchaseInput;
      this.mapPurchaseToForm();
    }
    this.form.controls.materialIds.valueChanges.subscribe(() => this.updateUnit());
    this.form.controls.quantity.valueChanges.subscribe(() => this.updateUnitPrice());
    this.form.controls.scale.valueChanges.subscribe(() => this.updateUnitPrice());
    this.form.controls.totalPrice.valueChanges.subscribe(() => this.updateUnitPrice());
    this.preselectMaterial(this.activatedRoute.snapshot.queryParamMap.get('material'));
    this.updateUnit();
  }

  /** Al llegar desde la ficha de un material («Registrar compra»), la compra ya lleva ese material. */
  private preselectMaterial(materialId: string | null) {
    const material = materialId && this.isNewAction ? this.materialService.findById(materialId) : undefined;
    if (material) {
      this.form.controls.materialIds.at(0)?.controls.materialId.setValue(material.id);
    }
  }

  private selectedMaterialIds(): string[] {
    return this.form.controls.materialIds.controls
      .map((row) => firstValue(row.controls.materialId.value) ?? '')
      .filter(Boolean);
  }

  /** La unidad sale del primer material elegido; con ella, las escalas que se ofrecen. */
  private updateUnit() {
    const first = this.selectedMaterialIds()[0];
    const unit = (first ? this.materialService.findById(first)?.priceCalculation : undefined)
      ?? materialUnitOfPurchase(this.purchase.priceCalculation);
    if (unit !== this.unit) {
      this.unit = unit as MaterialUnit | undefined;
      const current = firstValue(this.form.controls.scale.value);
      const keys = this.unit ? [...COMMON_SCALES[this.unit]] : [];
      // Una compra antigua puede estar en una escala que ya no se propone (decagramos...): se mantiene.
      if (current && this.unit && SCALES[this.unit]?.[current] && !keys.includes(current)) {
        keys.push(current);
      }
      this.scaleOptions = keys.map((key) => ({ value: key, label: SCALES[this.unit!][key].label }));
      if (!current || !keys.includes(current)) {
        this.form.controls.scale.setValue(this.unit ? BASE_SCALE[this.unit] || null : null, { emitEvent: false });
      }
      this.form.controls.scale.setValidators(keys.length > 0 ? [Validators.required] : []);
      this.form.controls.scale.updateValueAndValidity({ emitEvent: false });
    }
    this.updateUnitPrice();
  }

  /** «Te sale a 29,90 €/kg» mientras escribe. */
  private updateUnitPrice() {
    const data = this.purchaseData();
    const price = data ? purchaseUnitPrice(data) : 0;
    this.unitPriceText = price > 0 && this.unit ? formatUnitPrice(price, this.unit) : '';
  }

  /** Lo que se guardaría, con el modo deducido del material y de cuántos lleva (U24). */
  private purchaseData() {
    const materialIds = this.selectedMaterialIds();
    const priceCalculation = purchaseModeFor(this.unit, materialIds.length);
    if (!priceCalculation) {
      return undefined;
    }
    return {
      priceCalculation,
      scale: firstValue(this.form.controls.scale.value) ?? '',
      quantity: this.form.controls.quantity.value ?? 0,
      units: materialIds.length > 1 ? materialIds.length : 0,
      totalPrice: this.form.controls.totalPrice.value ?? 0,
      materialIds,
    };
  }

  async save(createNew: boolean) {
    if (!this.formIsReady()) {
      return;
    }
    const data = this.purchaseData();
    if (!data) {
      this.notifications.error({
        header: 'Revisa la compra',
        message: this.unit === 'u'
          ? 'Las cosas que se cuentan por unidades (ganchos, bolsitas...) no van en pack: apunta una compra para cada material.'
          : 'Elige el material que has comprado.',
      });
      return;
    }
    this.mapFormToPurchase(data);
    const problems = validatePurchase(this.purchase, this.materialService.getAll());
    if (problems.length > 0) {
      this.notifications.error({
        header: 'Revisa la compra',
        message: this.problemMessage(problems[0]),
      });
      return;
    }
    const purchase = this.purchase as IPurchase;
    if (!await this.operationsService.savePurchase(purchase, this.isEditAction ? this.oldPurchase as IPurchase : undefined)) {
      return; // no se ha guardado: ya se ha avisado y el formulario sigue como estaba
    }
    if (createNew) {
      this.purchase = {} as IPurchaseInput;
      this.oldPurchase = {} as IPurchaseInput;
      this.form.reset({ date: toDateInputValue(new Date()), updateMaterialsQuantity: true, updateMaterialsPrice: true });
      this.form.controls.materialIds.clear();
      this.form.controls.materialIds.push(materialRow());
    }
    this.afterSave('Compra guardada', `La compra ${purchase.name} está guardada${purchase.updateMaterialsQuantity ? ' y sumada a lo que tienes' : ''}.`, createNew);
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
        return `${names(problem.materialIds)} no se mide igual que el primer material de la compra. En un pack, todos tienen que medirse igual (gramos, litros, metros...).`;
    }
  }

  private mapPurchaseToForm() {
    // Las compras antiguas pueden tener el modo con la clave al revés («u/m» → «m/u», L2).
    this.purchase.priceCalculation = normalizePurchaseMode(this.purchase.priceCalculation) ?? 'g';
    this.oldPurchase = CoreUtils.clone(this.purchase);
    this.form.controls.materialIds.clear();
    for (const materialId of this.purchase.materialIds ?? []) {
      this.form.controls.materialIds.push(materialRow(materialId));
    }
    if (this.form.controls.materialIds.length === 0) {
      this.form.controls.materialIds.push(materialRow());
    }
    this.form.patchValue({
      id: this.purchase.id || null,
      quantity: this.purchase.quantity,
      scale: firstValue(this.purchase.scale) || null,
      totalPrice: this.purchase.totalPrice,
      date: toDateInputValue(this.purchase.date) || null,
      sellerName: this.purchase.seller?.name || null,
      sellerUrl: this.purchase.seller?.url || null,
      description: this.purchase.description || null,
      updateMaterialsQuantity: !!this.purchase.updateMaterialsQuantity,
      updateMaterialsPrice: !!this.purchase.updateMaterialsPrice,
    });
  }

  private mapFormToPurchase(data: NonNullable<ReturnType<PurchasePageComponent['purchaseData']>>) {
    const value = this.form.controls;
    this.purchase.materialIds = data.materialIds;
    this.purchase.priceCalculation = data.priceCalculation;
    this.purchase.scale = data.scale;
    this.purchase.quantity = data.quantity;
    this.purchase.units = data.units;
    this.purchase.totalPrice = data.totalPrice;
    this.purchase.relativePrice = purchaseUnitPrice(data);
    this.purchase.date = fromDateInputValue(value.date.value) ?? fromDateInputValue(new Date())!;
    this.purchase.seller = {
      name: value.sellerName.value?.trim() || '',
      url: value.sellerUrl.value?.trim() || '',
    };
    this.purchase.description = value.description.value || '';
    this.purchase.updateMaterialsQuantity = !!value.updateMaterialsQuantity.value;
    this.purchase.updateMaterialsPrice = !!value.updateMaterialsPrice.value;
  }

  async openSurfaceCalculator() {
    const scale = firstValue(this.form.controls.scale.value);
    const label = scale && this.unit ? SCALES[this.unit][scale]?.label : UNIT_NAMES.m2.plural;
    try {
      const result = await this.surfaceCalculatorModal.open(label?.replace(/cuadrados/i, '').trim());
      this.form.controls.quantity.setValue(result);
      this.form.controls.quantity.markAsDirty();
    } catch {
      // Cerró la calculadora sin usarla.
    }
  }

  addMaterial() {
    this.form.controls.materialIds.push(materialRow());
  }

  removeMaterial(index: number) {
    this.form.controls.materialIds.removeAt(index);
    this.form.markAsDirty();
  }

  edit() {
    this.action = 'edit';
  }

}
