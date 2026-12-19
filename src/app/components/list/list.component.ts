import { Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, ChangeDetectionStrategy } from '@angular/core';
import { FormControl } from '@angular/forms';
import { Subscription } from 'rxjs';
import { ColumnDefinition, DatatableAction, RowActionEvent } from 'src/app/components/datatable/datatable.component';
import { matchesSearch } from 'src/libs/domain';
import { CoreUtils } from 'src/libs/utils/core.utils';

export type ListAction = 'view' | 'edit' | 'delete';

const ACTIONS: Record<ListAction, DatatableAction> = {
  view: { name: 'view', label: 'Ver' },
  edit: { name: 'edit', label: 'Editar' },
  delete: { name: 'delete', label: 'Eliminar', variant: 'danger' },
};

/**
 * Lista de una pantalla (materiales, compras...): buscador, botón «Nuevo», tabla con «Ver», «Editar»
 * y «Eliminar» a la vista, páginas solo si hacen falta y un mensaje cuando no hay nada (U14–U16).
 * Los filtros propios de cada lista van dentro, con el atributo `filters`.
 */
@Component({
    selector: 'app-list',
    templateUrl: './list.component.html',
    styleUrls: ['./list.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ListComponent implements OnInit, OnChanges, OnDestroy {

  /** Lo que se puede enseñar (ya filtrado por la vista que haya elegido). */
  @Input() items: readonly any[] = [];
  /** ¿Hay algo apuntado en esta lista, aunque el filtro no lo enseñe? Si no, se invita a crear el primero. */
  @Input() hasAny?: boolean;
  @Input() columns: ColumnDefinition[] = [];
  /** Textos de cada registro en los que se busca. Por defecto, el nombre y la descripción. */
  @Input() searchText: (item: any) => (string | number | null | undefined)[] = (item) => [item?.name, item?.description];
  @Input() searchPlaceholder = 'Escribe para buscar...';
  @Input() newLabel = 'Nuevo';
  @Input() newLink?: string;
  /** Lo que se dice cuando no hay nada apuntado todavía. */
  @Input() emptyMessage = 'Todavía no hay nada apuntado aquí.';
  /** Lo que se dice cuando el filtro elegido no deja ver nada. */
  @Input() emptyFilterMessage = 'No hay nada que enseñar con lo que has elegido.';
  @Input() loading = false;
  @Input() pageSize = 50;
  @Input() actions: ListAction[] = ['view', 'edit', 'delete'];

  @Output() view = new EventEmitter<any>();
  @Output() edit = new EventEmitter<any>();
  @Output() delete = new EventEmitter<any>();

  readonly searchId = `buscar-${CoreUtils.createUUID()}`;
  readonly searchControl = new FormControl('', { nonNullable: true });
  page = 1;
  maxPages = 1;
  filtered: any[] = [];
  pageItems: any[] = [];
  tableColumns: ColumnDefinition[] = [];
  private readonly subscriptions = new Subscription();

  get anyRecords(): boolean {
    return this.hasAny ?? this.items.length > 0;
  }

  get searching(): boolean {
    return this.searchControl.value.trim().length > 0;
  }

  ngOnInit(): void {
    this.subscriptions.add(this.searchControl.valueChanges.subscribe(() => {
      this.page = 1;
      this.refresh();
    }));
  }

  ngOnChanges(): void {
    this.tableColumns = [...this.columns, {
      name: 'actions',
      label: '',
      type: 'action',
      attributes: { justify: 'right', style: 'white-space: nowrap;' },
      rowActions: this.actions.map((action) => ACTIONS[action]),
    }];
    this.refresh();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  clearSearch() {
    this.searchControl.setValue('');
  }

  goToPage(page: number) {
    this.page = Math.min(Math.max(1, page), this.maxPages);
    this.refresh();
  }

  handleRowAction(event: RowActionEvent) {
    const emitter = { view: this.view, edit: this.edit, delete: this.delete }[event.action.name as ListAction];
    emitter?.emit(event.row);
  }

  private refresh() {
    const term = this.searchControl.value;
    this.filtered = this.items.filter((item) => matchesSearch(this.searchText(item), term));
    this.maxPages = Math.max(1, Math.ceil(this.filtered.length / this.pageSize));
    this.page = Math.min(this.page, this.maxPages);
    const start = (this.page - 1) * this.pageSize;
    this.pageItems = this.filtered.slice(start, start + this.pageSize);
  }
}
