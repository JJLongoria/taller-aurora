import { Component, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { DetailPage } from 'src/app/base/detail-page/detail-page';
import { ImageViewerModalComponent } from 'src/app/components/image-viewer-modal/image-viewer-modal.component';
import { IpcService } from 'src/app/services/ipc.service';
import { ToolService } from 'src/app/services/tool.service';
import { roundTo } from 'src/libs/domain';
import { ITool, IToolInput } from 'src/libs/types/tool.interface';
import { imageSrc } from 'src/libs/utils/image.utils';

@Component({
    selector: 'app-tool-page',
    templateUrl: './tool-page.component.html',
    styleUrls: ['./tool-page.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ToolPageComponent extends DetailPage implements OnInit {

  @ViewChild('imageViewerModal') private imageViewerModal!: ImageViewerModalComponent;
  tool: IToolInput = {} as IToolInput;
  form = new FormGroup({
    id: new FormControl<string | null>(null),
    name: new FormControl<string | null>(null, [Validators.required]),
    description: new FormControl<string | null>(null),
    price: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
    location: new FormControl<string | null>(null),
    electric: new FormControl<boolean | null>(null),
    power: new FormControl<number | null>(null, [Validators.min(0)]),
    consumption: new FormControl<number | null>(null),
    amortizationUses: new FormControl<number | null>(null, [Validators.min(1)]),
    usePrice: new FormControl<number | null>(null),
    amortized: new FormControl<boolean | null>(null),
    uses: new FormControl<number | null>(null),
    broken: new FormControl<boolean | null>(null),
  });
  tmpImg = '';
  imgPath = '';
  previewSrc = '';
  oldImgPath = '';

  get title(): string {
    if (this.action === 'new') {
      return 'Nueva herramienta';
    }
    if (this.action === 'edit') {
      return 'Editar: ' + this.tool.name;
    }
    return this.tool.name;
  }

  constructor(
    private readonly toolService: ToolService,
    private readonly activatedRoute: ActivatedRoute,
    private readonly ipcService: IpcService
  ) {
    super();
  }

  ngOnInit(): void {
    this.action = this.activatedRoute.snapshot.paramMap.get('action') || 'new';
    const id = this.activatedRoute.snapshot.paramMap.get('id');
    if (id) {
      this.tool = this.toolService.findById(id) || {} as IToolInput;
      this.mapToolToForm();
    }
    this.form.controls.amortizationUses.valueChanges.subscribe(() => this.updateUsePrice());
    this.form.controls.price.valueChanges.subscribe(() => this.updateUsePrice());
    this.form.controls.power.valueChanges.subscribe((value) => {
      if (value) {
        this.form.controls.consumption.setValue(value / 1000);
      } else {
        this.form.controls.consumption.setValue(null);
      }
    });
  }

  /** Lo que te costó entre los usos para amortizarla (con 4 decimales: un molde puede salir a 0,0125 € por uso). */
  private updateUsePrice() {
    const price = this.form.controls.price.value;
    const uses = this.form.controls.amortizationUses.value;
    this.form.controls.usePrice.setValue(price && uses ? roundTo(price / uses, 4) : null);
  }

  async save(createNew: boolean) {
    if (!this.formIsReady()) {
      return;
    }
    this.mapFormToTool();
    const tool = this.tool as ITool;
    const saved = this.isNewAction ? await this.toolService.addOne(tool) : await this.toolService.saveOne(tool);
    if (!saved) {
      return; // no se ha guardado: ya se ha avisado y el formulario sigue como estaba
    }
    if (this.isEditAction && this.imgPath !== this.oldImgPath) {
      this.ipcService.invoke('deleteImage', this.oldImgPath);
    }
    if (createNew) {
      // Otra herramienta desde cero, también sin la foto de la anterior (si no, la compartirían).
      this.tool = {} as IToolInput;
      this.imgPath = '';
      this.tmpImg = '';
      this.oldImgPath = '';
      this.previewSrc = '';
      this.form.reset();
    }
    this.afterSave('Herramienta guardada', `«${tool.name}» está guardada.`, createNew);
  }

  private mapToolToForm() {
    this.imgPath = this.tool.image;
    this.oldImgPath = this.imgPath;
    this.previewSrc = imageSrc(this.imgPath);
    this.form.patchValue({
      id: this.tool.id,
      name: this.tool.name,
      description: this.tool.description,
      price: this.tool.price,
      location: this.tool.location,
      electric: this.tool.electric,
      power: this.tool.power,
      consumption: this.tool.consumption,
      amortizationUses: this.tool.amortizationUses,
      usePrice: this.tool.usePrice,
      amortized: this.tool.amortized,
      uses: this.tool.uses,
      broken: this.tool.broken,
    });
  }

  private mapFormToTool() {
    this.tool = {
      id: this.tool.id,
      name: this.form.controls.name.value || '',
      description: this.form.controls.description.value || '',
      price: this.form.controls.price.value || 0,
      location: this.form.controls.location.value || '',
      electric: this.form.controls.electric.value || false,
      power: this.form.controls.power.value || 0,
      consumption: this.form.controls.consumption.value || 0,
      amortizationUses: this.form.controls.amortizationUses.value || 0,
      usePrice: this.form.controls.usePrice.value || 0,
      amortized: this.form.controls.amortized.value || false,
      uses: this.form.controls.uses.value || 0,
      broken: this.form.controls.broken.value || false,
      image: this.imgPath
    };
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
