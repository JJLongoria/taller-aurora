import { Component, ChangeDetectionStrategy } from '@angular/core';

/** Tema de la ayuda. Los estilos son los de `.help-topic` en `src/styles.css`. */
@Component({
    selector: 'app-production-help-page',
    templateUrl: './production-help-page.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ProductionHelpPageComponent { }
