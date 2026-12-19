import { Pipe, PipeTransform } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { IMAGE_SCHEME, imageSrc } from 'src/libs/utils/image.utils';

/**
 * Dirección de una foto guardada: `[src]="foto | imageUrl"`.
 *
 * Angular 14 solo deja pasar en `src` unos pocos esquemas (http, file, data...) y marcaría como «unsafe:»
 * las fotos que sirve el proceso principal (`taller-imagen://`). Esas, y solo esas, se dan por seguras.
 */
@Pipe({
    name: 'imageUrl',
    standalone: false
})
export class ImageUrlPipe implements PipeTransform {

  constructor(private readonly sanitizer: DomSanitizer) { }

  transform(image: string | null | undefined): SafeUrl | string {
    const src = imageSrc(image);
    return src.startsWith(`${IMAGE_SCHEME}://`) ? this.sanitizer.bypassSecurityTrustUrl(src) : src;
  }
}
