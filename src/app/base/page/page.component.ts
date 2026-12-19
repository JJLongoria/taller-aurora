import { Component, Input, ChangeDetectionStrategy } from '@angular/core';

@Component({
    selector: 'app-page',
    templateUrl: './page.component.html',
    styleUrls: ['./page.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class PageComponent {

  @Input() title?: string;
  /** Tema de la ayuda que explica esta pantalla («materials» → «/help/materials»). */
  @Input() help?: string;

}
