import { Component, Input, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FormControl } from '@angular/forms';
import { TextInputComponent } from '../text-input/text-input.component';

@Component({
    selector: 'app-textarea-input',
    templateUrl: './textarea-input.component.html',
    styleUrls: ['./textarea-input.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class TextareaInputComponent extends TextInputComponent implements OnInit {

  @Input() rows: number = 5;

  constructor() {
    super();
  }

}
