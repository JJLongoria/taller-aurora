import { Component, Input, ChangeDetectionStrategy } from '@angular/core';

/** El «?» que explica un concepto al pasar el ratón por encima (o al llegar con el tabulador). */
@Component({
    selector: 'app-help-tip',
    templateUrl: './help-tip.component.html',
    styleUrls: ['./help-tip.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class HelpTipComponent {
  @Input() text = '';
}
