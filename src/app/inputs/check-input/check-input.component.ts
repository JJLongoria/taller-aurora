import { Component, Input, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FormControl } from '@angular/forms';
import { InputComponent } from 'src/app/base/input/input.component';

let nextCheckId = 0;

@Component({
    selector: 'app-check-input',
    templateUrl: './check-input.component.html',
    styleUrls: ['./check-input.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class CheckInputComponent extends InputComponent implements OnInit {

  /** Para que pulsar el texto también marque la casilla (U28). */
  readonly inputId = `check-${++nextCheckId}`;

  @Input() override control: FormControl<boolean | null> = new FormControl<boolean | null>(null);
  @Input() override set readonly(value: boolean) {
    super.readonly = value;
    if (value) {
      this.control?.disable();
    } else {
      this.control?.enable();
    }
  }
  constructor() {
    super();
  }

  ngOnInit(): void {
  }

}
