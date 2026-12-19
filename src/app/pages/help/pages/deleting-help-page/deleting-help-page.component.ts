import { Component, ChangeDetectionStrategy } from '@angular/core';

/** Tema de la ayuda. Los estilos son los de `.help-topic` en `src/styles.css`. */
@Component({
    selector: 'app-deleting-help-page',
    templateUrl: './deleting-help-page.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class DeletingHelpPageComponent { }
