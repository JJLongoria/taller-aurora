import { Component, Input, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FormControl } from '@angular/forms';
import { Subscription } from 'rxjs';
import { InputComponent } from 'src/app/base/input/input.component';

export interface SelectItem {
  value?: string | null;
  label: string;
}

@Component({
    selector: 'app-select-input',
    templateUrl: './select-input.component.html',
    styleUrls: ['./select-input.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class SelectInputComponent extends InputComponent implements OnInit, OnDestroy {

  @Input() multiple: boolean = false;
  @Input() floatingLabel: boolean = false;
  @Input() valueField: string = 'value';
  @Input() labelField: string = 'label';
  /** La opción vacía («Sin elegir»). Puede cambiar (por ejemplo, «—» mirando la ficha y «Día» al editarla). */
  @Input() set firstValueLabel(label: string | undefined) {
    this._firstValueLabel = label;
    this.prepareValues();
  }
  get firstValueLabel() {
    return this._firstValueLabel;
  }
  private _firstValueLabel?: string;
  /** Nombre del desplegable para quien no ve la etiqueta (cuando un campo tiene dos, como día y mes). */
  @Input() ariaLabel?: string;
  @Input() size: number = 0;
  @Input() messageWhenValueIsMissing?: string;
  @Input() override control!: FormControl<string | string[] | null>;
  @Input() set values(values: readonly any[]) {
    this._values = values;
    this.prepareValues();
  }
  get values() {
    return this._values;
  }
  @Input() override set readonly(value: boolean) {
    super.readonly = value;
    if (value) {
      this.control?.disable();
    } else {
      this.control?.enable();
    }
  }

  private _values: readonly any[] = [];
  items: SelectItem[] = [];
  subscription?: Subscription;
  /** Ya han llegado todas las entradas (el orden en que llegan depende de la plantilla). */
  private initialized = false;

  constructor() {
    super();
  }

  ngOnInit(): void {
    this.initialized = true;
    this.prepareValues();
    /*this.subscription = this.control.valueChanges.subscribe((value) => {
      if (!this.multiple && value) {
        this.control.setValue(value[0], {
          emitEvent: false,
        });
      }
    });*/
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  private prepareValues() {
    this.items = [];
    if (this.firstValueLabel) {
      // La opción vacía vale '': con null, el desplegable no marcaría ninguna opción y saldría en blanco.
      this.items.push({
        value: '',
        label: this.firstValueLabel,
      });
      if (this.control && this.control.value == null) {
        this.control.setValue('');
      }
    }
    for (const value of this._values) {
      const val = value[this.valueField];
      this.items.push({
        value: val,
        label: value[this.labelField],
      });
    }
    // Sin opción vacía, el campo empieza en la primera opción.
    if (this.initialized && !this.firstValueLabel && this.control && !this.control.value) {
      this.control.setValue(this._values[0]?.value);
    }
  }
}
