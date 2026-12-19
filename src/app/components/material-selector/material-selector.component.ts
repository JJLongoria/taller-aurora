import { Component, EventEmitter, Input, OnInit, Output, ChangeDetectionStrategy } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { SelectItem } from 'src/app/inputs/select-input/select-input.component';
import { MaterialService } from 'src/app/services/material.service';
import { IMaterial } from 'src/libs/types/material.interface';
import { COMMON_SCALES, MaterialUnit, SCALES, firstValue, formatMoney, formatQuantity, formatUnitPrice } from 'src/libs/domain';

@Component({
    selector: 'app-material-selector',
    templateUrl: './material-selector.component.html',
    styleUrls: ['./material-selector.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class MaterialSelectorComponent implements OnInit {

  @Output() onRemove: EventEmitter<number> = new EventEmitter<number>();
  @Output() costChange: EventEmitter<any> = new EventEmitter<any>();
  @Input() isViewAction: boolean = false;
  @Input() isEditAction: boolean = false;
  @Input() isNewAction: boolean = true;
  @Input() index = 0;
  @Input() formGroup = new FormGroup({
    materialId: new FormControl<string | string[] | null>(null, [Validators.required]),
    scale: new FormControl<string | string[] | null>(null, [Validators.required]),
    quantity: new FormControl<number | null>(null, [Validators.required, Validators.min(0.0001)]),
    normalizedQuantity: new FormControl<number | null>(null),
    cost: new FormControl<number | null>(null),
    price: new FormControl<number | null>(null),
  });
  scale: any;
  scaleOptions?: SelectItem[];
  material?: IMaterial;

  /** «Tienes 850 gramos». */
  get stockText(): string {
    return formatQuantity(this.material?.quantity || 0, this.material?.priceCalculation);
  }

  /** Lo que cuesta lo que lleva una pieza, al precio más alto pagado. */
  get costText(): string {
    return formatMoney(this.formGroup.controls.cost.value || 0);
  }

  /** «29,90 €/kg» o «Sin precio» si aún no tiene compras. */
  get priceText(): string {
    const price = this.material?.highPrice || 0;
    return price > 0 ? formatUnitPrice(price, this.material?.priceCalculation) : 'sin precio todavía';
  }


  constructor(
    public readonly materialService: MaterialService
  ) { }

  ngOnInit(): void {
    this.formGroup.controls.materialId.valueChanges.subscribe((value: string | string[] | null) => {
      const val = Array.isArray(value) ? value[0] : value;
      if (!val) {
        return;
      }
      this.setMaterial(val, true);
      this.calculatePricesAndCosts();
    });
    this.formGroup.controls.scale.valueChanges.subscribe((value: string | string[] | null) => {
      const val = Array.isArray(value) ? value[0] : value;
      if (!val) {
        return;
      }
      this.calculatePricesAndCosts(val);
    });
    this.formGroup.controls.quantity.valueChanges.subscribe((value: number | null) => {
      if (!this.material) {
        return;
      }
      this.calculatePricesAndCosts(undefined, value);
    });
    // Sin material no hay escalas que elegir: se ponen al elegirlo.
    this.scale = SCALES['g'];
    this.scaleOptions = [];
    if (this.formGroup.controls.materialId.value) {
      const val = Array.isArray(this.formGroup.controls.materialId.value) ? this.formGroup.controls.materialId.value[0] : this.formGroup.controls.materialId.value;
      this.setMaterial(val);
      this.calculatePricesAndCosts();
    }
    if (this.formGroup.controls.scale.value) {
      const val = Array.isArray(this.formGroup.controls.scale.value) ? this.formGroup.controls.scale.value[0] : this.formGroup.controls.scale.value;
      if (!val) {
        return;
      }
      this.calculatePricesAndCosts(val);
    }
    if (this.formGroup.controls.quantity.value) {
      if (!this.material) {
        return;
      }
      this.calculatePricesAndCosts(undefined, this.formGroup.controls.quantity.value);
    }
  }

  /** true si la variante lleva un material que se ha borrado. */
  missing = false;

  /**
   * Busca el material y prepara las escalas que se ofrecen: las de siempre (gramos y kilos,
   * mililitros y litros...) y la que ya tuviera la línea. Al elegir el material a mano
   * (`pickScale`), si la escala no le vale se pone la primera, para no tener que elegirla.
   */
  private setMaterial(id: string | null | undefined, pickScale = false) {
    this.material = id ? this.materialService.findById(id) as IMaterial | undefined : undefined;
    this.missing = !!id && !this.material;
    const unit = (this.material?.priceCalculation ?? 'g') as MaterialUnit;
    // Los materiales por unidades no tienen escalas: se ofrece «Unidades» para que el formulario sea válido.
    this.scale = SCALES[unit] ?? { u: { label: 'Unidades', multiplier: 1 } };
    const current = firstValue(this.formGroup.controls.scale.value);
    const keys = SCALES[unit] ? [...(COMMON_SCALES[unit] ?? [])] : ['u'];
    if (current && this.scale[current] && !keys.includes(current)) {
      keys.push(current);
    }
    this.scaleOptions = keys.map((key) => ({ value: key, label: this.scale[key].label }));
    if (pickScale && (!current || !this.scale[current])) {
      this.formGroup.controls.scale.setValue(keys[0]);
    }
  }

  removeMaterial() {
    this.onRemove.emit(this.index);
  }

  private calculatePricesAndCosts(value?: string | null, quantity?: number | null) {
    const selectedScale = !!value ? value : Array.isArray(this.formGroup.controls.scale.value) ? this.formGroup.controls.scale.value[0] : this.formGroup.controls.scale.value;
    const scaleData = selectedScale ? this.scale[selectedScale] : null;
    const multiplier = scaleData ? scaleData.multiplier : 1;
    const quantityMultiplied = quantity ? (quantity || 0) * multiplier : (this.formGroup.controls.quantity.value || 0) * multiplier;
    this.formGroup.controls.normalizedQuantity.setValue(quantityMultiplied);
    this.formGroup.controls.cost.setValue((this.material?.highPrice || 0) * quantityMultiplied);
    this.formGroup.controls.price.setValue(this.material?.highPrice || 0);
    this.costChange.emit({ index: this.index, value });
  }

}
