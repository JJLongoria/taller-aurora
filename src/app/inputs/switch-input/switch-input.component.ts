import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { CheckInputComponent } from '../check-input/check-input.component';

@Component({
    selector: 'app-switch-input',
    templateUrl: './switch-input.component.html',
    styleUrls: ['./switch-input.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class SwitchInputComponent extends CheckInputComponent implements OnInit {

  constructor() {
    super();
   }

}
