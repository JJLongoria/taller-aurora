import { Component, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { DialogSize, ModalComponent } from 'src/app/base/modal/modal.component';
import { imageSrc } from 'src/libs/utils/image.utils';

@Component({
    selector: 'app-image-viewer-modal',
    templateUrl: './image-viewer-modal.component.html',
    styleUrls: ['./image-viewer-modal.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ImageViewerModalComponent implements OnInit {

  @ViewChild('modal') private modal!: ModalComponent;
  imgSrc = '';

  constructor() { }

  ngOnInit(): void {
  }

  /** @param imgSrc nombre de la foto guardada o su dirección */
  open(imgSrc: string) {
    this.imgSrc = imageSrc(imgSrc);
    // Solo se mira: cerrarlo no es un error.
    return this.modal?.open(undefined, { centered: true, size: DialogSize.lg })?.catch(() => undefined);
  }



}
