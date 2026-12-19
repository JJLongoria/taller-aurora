import { Component, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { DialogMode, DialogSize, ModalComponent } from 'src/app/base/modal/modal.component';
import { MaterialService } from 'src/app/services/material.service';
import { IMaterial } from 'src/libs/types/material.interface';
import { imageSrc } from 'src/libs/utils/image.utils';

@Component({
    selector: 'app-material-viewer-modal',
    templateUrl: './material-viewer-modal.component.html',
    styleUrls: ['./material-viewer-modal.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class MaterialViewerModalComponent implements OnInit {
  @ViewChild('modal') private modal!: ModalComponent;
  mode: DialogMode = DialogMode.View;
  material: IMaterial = {} as IMaterial;
  get title(): string {
    return 'Material: ' + (this.material?.name || '');
  }

  form = new FormGroup({
    name: new FormControl<string | null>(null),
    description: new FormControl<string | null>(null),
  });
  previewImg = '';
  constructor(
    private readonly materialService: MaterialService
  ) { }

  ngOnInit(): void {
  }

  cancel() {
    this.form.reset();
    this.modal.dismiss();
  }

  async open(productId?: string) {
    this.form.reset();
    this.material = this.materialService.findById(productId || '');
    this.mapProductToForm();
    // Solo se mira: cerrarlo no es un error.
    return this.modal?.open(this.mode, {
      centered: true,
      size: DialogSize.xl,
    })?.catch(() => undefined);
  }

  mapProductToForm() {
    this.previewImg = imageSrc(this.material.image);
    this.form.controls.name.setValue(this.material.name || '');
    this.form.controls.description.setValue(this.material.description || '');
  }

}
