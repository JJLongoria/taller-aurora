import { Component, Input, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FormControl } from '@angular/forms';
import { Subscription } from 'rxjs';
import { InputComponent } from 'src/app/base/input/input.component';
import { toDateInputValue } from 'src/libs/domain';

/**
 * Campo de fecha. El control puede traer una fecha guardada de cualquier forma (`Date`, texto ISO
 * o «2026-12-18»): se enseña siempre su día. Lo que elige el usuario se devuelve como «2026-12-18»;
 * las páginas lo guardan con `fromDateInputValue`.
 */
@Component({
    selector: 'app-date-input',
    templateUrl: './date-input.component.html',
    styleUrls: ['./date-input.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class DateInputComponent extends InputComponent implements OnInit, OnDestroy {

  @Input() placeholder: string = '';
  @Input() floatingLabel: boolean = false;
  @Input() min?: Date;
  @Input() max?: Date;
  @Input() messageWhenValueIsMissing?: string;
  @Input() messageWhenWrongMinValue?: string;
  @Input() messageWhenWrongMaxValue?: string;
  @Input() override control!: FormControl<Date | string | null>;

  /** Lo que muestra el `<input type="date">`: siempre «aaaa-mm-dd». */
  readonly inputControl = new FormControl<string>('', { nonNullable: true });
  private readonly subscriptions = new Subscription();

  constructor() {
    super();
  }

  ngOnInit(): void {
    this.showValue(this.control.value);
    this.syncDisabled();
    this.subscriptions.add(this.control.valueChanges.subscribe((value) => this.showValue(value)));
    this.subscriptions.add(this.control.statusChanges.subscribe(() => this.syncDisabled()));
    this.subscriptions.add(this.inputControl.valueChanges.subscribe((text) => {
      this.control.setValue(text || null, { emitEvent: false });
      this.control.markAsDirty();
      this.control.updateValueAndValidity();
    }));
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  onBlur() {
    this.control.markAsTouched();
  }

  private showValue(value: Date | string | null) {
    const text = toDateInputValue(value);
    if (text !== this.inputControl.value) {
      this.inputControl.setValue(text, { emitEvent: false });
    }
  }

  private syncDisabled() {
    if (this.control.disabled && this.inputControl.enabled) {
      this.inputControl.disable({ emitEvent: false });
    } else if (this.control.enabled && this.inputControl.disabled) {
      this.inputControl.enable({ emitEvent: false });
    }
  }
}
