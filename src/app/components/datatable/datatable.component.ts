import { Component, EventEmitter, Input, OnInit, Output, ChangeDetectionStrategy } from '@angular/core';
import { CoreUtils } from 'src/libs/utils/core.utils';
import { DateFormatOptions } from 'src/libs/utils/date.utils';
import { formatDay, formatMoney, formatNumber } from 'src/libs/domain';

export interface ColumnAttributes {
  minWidth?: number;
  width?: number;
  maxWidth?: number;
  align?: 'top' | 'middle' | 'bottom';
  justify?: 'left' | 'center' | 'right';
  style?: string;
  class?: string;
  icon?: {
    name: string;
    altText?: string;
    position?: 'left' | 'right';
    color?: string;
  }
  tooltip?: string;
  sortable?: boolean;
};

export interface ColumnTypeAttributes {
  dateFormat?: {
    locale: string;
    options?: DateFormatOptions;
  };
  decimalPlaces?: number;
  round?: boolean;
  collapse?: boolean;
  showAsMenu?: boolean;
  menuAlign?: 'bottom-start' | 'bottom-end' | 'top-start' | 'top-end';
}

export interface ColumnDefinition {
  name: string;
  label: string;
  /** `money`: «1.234,50 €». `number`: formato español, con hasta `decimalPlaces` decimales (2 si no se dice). */
  type?: 'string' | 'number' | 'money' | 'date' | 'datetime' | 'time' | 'boolean' | 'action';
  editable?: boolean;
  attributes?: ColumnAttributes;
  headerAttributes?: ColumnAttributes;
  typeAttributes?: ColumnTypeAttributes;
  actions?: DatatableAction[];
  rowActions?: DatatableAction[];
  link?: {
    href?: string;
    params?: { [key:string]: string };
    onClick?: (row: any, index: number) => any;
  };
  transform?: (row: any) => any;
  /** Texto pequeño debajo del valor (por ejemplo, la descripción debajo del nombre). */
  subtitle?: (row: any) => string | null | undefined;
  /** Etiqueta de color junto al valor (por ejemplo, «Quedan pocos»). */
  badge?: (row: any) => { text: string; variant: 'danger' | 'warning' | 'success' | 'secondary' | 'info' } | null | undefined;
}

export interface DatatableAction {
  name: string;
  label?: string;
  icon?: {
    name?: string;
    src?: string;
    altText?: string;
    position?: 'left' | 'right';
    color?: string;
  },
  tooltip?: string;
  /** Color del botón cuando las acciones se ven como botones (no en menú). */
  variant?: 'primary' | 'secondary' | 'danger' | 'light';
  toggle?: boolean;
  checked?: boolean | ((row: any) => boolean);
  disabled?: boolean | ((row: any) => boolean);
  hide?: boolean | ((row: any) => boolean);
}

export interface RowActionEvent {
  action: DatatableAction;
  index: number;
  row: any;
}

export interface CellActionEvent {
  action: DatatableAction;
  column: ColumnDefinition;
}

@Component({
    selector: 'app-datatable',
    templateUrl: './datatable.component.html',
    styleUrls: ['./datatable.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class DatatableComponent implements OnInit {

  @Output() onRowAction: EventEmitter<RowActionEvent> = new EventEmitter();
  @Output() onCellAction: EventEmitter<CellActionEvent> = new EventEmitter();
  @Output() onSort: EventEmitter<ColumnDefinition> = new EventEmitter();

  @Input() keyField?: string;
  @Input() columns?: ColumnDefinition[];
  @Input() data?: any[];
  @Input() hideHeader?: boolean;
  @Input() showCheckbox?: boolean;
  @Input() selectedRows?: number[];
  @Input() editable?: boolean;
  @Input() showRowNumber?: boolean;
  @Input() rowNumberOffset?: number;

  _selectedRows?: any[];

  constructor() {

  }

  handleRowAction(action: DatatableAction, row: any, index: number) {
    this.onRowAction.emit({ action, row, index });
  }

  handleCellAction(action: DatatableAction, column: ColumnDefinition) {
    this.onCellAction.emit({ action, column });
  }

  handleSort(column: ColumnDefinition) {
    this.onSort.emit(column);
  }

  ngOnInit(): void {
  }

  ngOnDestroy(): void {
    this.data = undefined;
    this.columns = undefined;
  }

  getSelectedRows() {
    return this._selectedRows;
  }

  getDraftValues() {
    return this._selectedRows;
  }

  getCellData(row: any, column: ColumnDefinition) {
    if (column.transform) {
      // Un número calculado se formatea igual que uno guardado; un texto se deja como viene.
      const value = column.transform(row);
      return typeof value === 'number' ? this.formatCellData(value, column) : value;
    }
    const data = column.name.split('.').reduce((value, key) => value?.[key], row);
    return this.formatCellData(data, column);
  }

  getLink(row: any, column: ColumnDefinition) {
    if (column.link) {
      let href = column.link.href ?? '';
      if (column.link.params) {
        for(const paramKey in column.link.params){
          const field = column.link.params[paramKey];
          href = href.replace(`:${paramKey}`, row[field]);
        }
      }
      return href;
    }
    return '#';
  }

  getCellStyle(column: ColumnDefinition) {
    let style = '';
    if (column.attributes?.minWidth) {
      style += `min-width: ${column.attributes.minWidth}px;`;
    } else if (column.headerAttributes?.minWidth) {
      style += `min-width: ${column.headerAttributes.minWidth}px;`;
    }
    if (column.attributes?.width) {
      style += `width: ${column.attributes.width}px;`;
    } else if (column.headerAttributes?.width) {
      style += `width: ${column.headerAttributes.width}px;`;
    }
    if (column.attributes?.maxWidth) {
      style += `max-width: ${column.attributes.maxWidth}px;`;
    } else if (column.headerAttributes?.maxWidth) {
      style += `max-width: ${column.headerAttributes.maxWidth}px;`;
    }
    if (column.attributes?.align) {
      style += `vertical-align: ${column.attributes.align};`;
    }
    if (column.attributes?.justify) {
      style += `text-align: ${column.attributes.justify};`;
    }
    if (column.attributes?.style) {
      style += column.attributes.style;
    }
    return style;
  }

  getHeaderStyle(column: ColumnDefinition) {
    let style = '';
    if (column.headerAttributes?.minWidth) {
      style += `min-width: ${column.headerAttributes.minWidth}px;`;
    } else if (column.attributes?.minWidth) {
      style += `min-width: ${column.attributes.minWidth}px;`;
    }
    if (column.headerAttributes?.width) {
      style += `width: ${column.headerAttributes.width}px;`;
    } else if (column.attributes?.width) {
      style += `width: ${column.attributes.width}px;`;
    }
    if (column.headerAttributes?.maxWidth) {
      style += `max-width: ${column.headerAttributes.maxWidth}px;`;
    } else if (column.attributes?.maxWidth) {
      style += `max-width: ${column.attributes.maxWidth}px;`;
    }
    if (column.headerAttributes?.align) {
      style += `vertical-align: ${column.headerAttributes.align};`;
    }
    if (column.headerAttributes?.justify) {
      style += `text-align: ${column.headerAttributes.justify};`;
    }
    if (column.headerAttributes?.style) {
      style += column.headerAttributes.style;
    }
    return style;
  }

  getHeaderClass(column: ColumnDefinition) {
    return column?.headerAttributes?.class || '';
  }

  getCellClass(column: ColumnDefinition) {
    return column?.attributes?.class || '';
  }

  private formatCellData(data: any, column: ColumnDefinition) {
    if (column.type === 'date') {
      if (CoreUtils.isNull(data) || data === '') {
        return '';
      }
      // Sin formato propio, el día de calendario (las fechas elegidas se guardan a medianoche UTC).
      return column.typeAttributes?.dateFormat ? this.formatDate(new Date(data), column) : formatDay(data);
    } else if (column.type === 'money') {
      return CoreUtils.isNull(data) || data === '' ? '' : formatMoney(Number(data));
    } else if (column.type === 'number') {
      if (CoreUtils.isNumber(data)) {
        return this.formatNumber(data, column);
      }
      return !CoreUtils.isNull(data) ? this.formatNumber(Number(data), column) : '';
    } else if (column.type === 'boolean') {
      if (CoreUtils.isBoolean(data)) {
        return data;
      }
      return data === 'true';
    }
    return data;
  }

  private formatDate(date: Date, column: ColumnDefinition) {
    if (Number.isNaN(date.getTime())) {
      return '';
    }
    return column?.typeAttributes?.dateFormat ? date.toLocaleDateString(column.typeAttributes.dateFormat.locale, column.typeAttributes.dateFormat.options) : date.toLocaleDateString('es-ES');
  }

  private formatNumber(number: number, column: ColumnDefinition) {
    return formatNumber(number, column?.typeAttributes?.decimalPlaces ?? 2);
  }

  getActions(actions?: DatatableAction[], row?: any) {
    return actions?.filter(action => !this.hideAction(action, row));
  }

  hideAction(action: DatatableAction, row: any) {
    if (action.hide) {
      if (typeof action.hide === 'boolean') {
        return action.hide;
      } else if (typeof action.hide === 'function') {
        return action.hide(row);
      }
    }
    return false;
  }

}
