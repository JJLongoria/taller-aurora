import { Component, EventEmitter, Input, OnInit, Output, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { CategoryService } from 'src/app/services/category.service';
import { MaterialService } from 'src/app/services/material.service';
import { IMaterial } from 'src/libs/types/material.interface';
import { firstValue, formatPriceRange, formatQuantity } from 'src/libs/domain';
import { MaterialViewerModalComponent } from '../material-viewer-modal/material-viewer-modal.component';

@Component({
    selector: 'app-purchase-material-selector',
    templateUrl: './purchase-material-selector.component.html',
    styleUrls: ['./purchase-material-selector.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class PurchaseMaterialSelectorComponent implements OnInit {

  @ViewChild('materialViewerModal') private materialViewerModal!: MaterialViewerModalComponent;
  @Output() onRemove: EventEmitter<number> = new EventEmitter<number>();
  @Input() isViewAction: boolean = false;
  @Input() isEditAction: boolean = false;
  @Input() isNewAction: boolean = true;
  @Input() index = 0;
  /** Se puede quitar (no si es el único material de la compra). */
  @Input() canRemove = true;
  @Input() formGroup = new FormGroup({
    materialId: new FormControl<string | string[] | null>(null, [Validators.required]),
  });

  material?: IMaterial;
  quantityText = '';
  priceText = '';
  categories = '';

  constructor(
    public readonly materialService: MaterialService,
    private readonly categoryService: CategoryService
  ) { }

  ngOnInit(): void {
    this.formGroup.controls.materialId.valueChanges.subscribe((value) => this.loadData(firstValue(value)));
    this.loadData(firstValue(this.formGroup.controls.materialId.value));
  }

  removeMaterial() {
    this.onRemove.emit(this.index);
  }

  loadData(materialId: string | null | undefined) {
    this.material = materialId ? this.materialService.findById(materialId) : undefined;
    if (!this.material) {
      return;
    }
    const unit = this.material.priceCalculation;
    this.quantityText = formatQuantity(this.material.quantity ?? 0, unit);
    this.priceText = formatPriceRange(this.material.lowPrice, this.material.highPrice, unit);
    this.categories = (this.material.categoryIds ?? [])
      .map((id) => this.categoryService.findById(id)?.name)
      .filter((name): name is string => !!name)
      .join(', ');
  }

  previewMaterial() {
    const materialId = firstValue(this.formGroup.controls.materialId.value);
    if (materialId) {
      this.materialViewerModal.open(materialId);
    }
  }


}
