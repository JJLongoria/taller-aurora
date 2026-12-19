import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ColumnDefinition } from 'src/app/components/datatable/datatable.component';
import { NotificationService } from 'src/app/services/notification.service';
import { OperationsService } from 'src/app/services/operations.service';
import { ProductService } from 'src/app/services/product.service';
import { SaleService } from 'src/app/services/sale.service';
import { calendarDay, firstValue, formatNumber } from 'src/libs/domain';
import { ISale } from 'src/libs/types/sale.interface';

@Component({
    selector: 'app-sales-page',
    templateUrl: './sales-page.component.html',
    styleUrls: ['./sales-page.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class SalesPageComponent implements OnInit, OnDestroy {

  sales: ISale[] = [];
  readonly columns: ColumnDefinition[] = [
    { name: 'salesDate', label: 'Fecha', type: 'date', attributes: { style: 'white-space: nowrap;' } },
    {
      name: 'products',
      label: 'Qué vendiste',
      link: { href: '/sale/view/:id', params: { id: 'id' } },
      transform: (row: ISale) => this.describe(row) || '(sin piezas)',
    },
    { name: 'units', label: 'Piezas', transform: (row: ISale) => formatNumber(row.units ?? 0, 0) },
    { name: 'price', label: 'Total', type: 'money' },
    { name: 'profit', label: 'Ganancia', type: 'money' },
    { name: 'name', label: 'Nº', attributes: { class: 'text-secondary' } },
  ];
  readonly searchText = (sale: ISale) => [sale.name, this.describe(sale)];
  private readonly subscriptions = new Subscription();

  constructor(
    public readonly saleService: SaleService,
    private readonly productService: ProductService,
    private readonly notificationService: NotificationService,
    private readonly operationsService: OperationsService,
    private readonly router: Router
  ) { }

  ngOnInit(): void {
    this.loadSales();
    this.subscriptions.add(this.saleService.onLoad.subscribe(() => this.loadSales()));
    this.subscriptions.add(this.productService.onLoad.subscribe(() => this.loadSales()));
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  /** Las más recientes primero. */
  loadSales() {
    this.sales = [...this.saleService.getAll()]
      .sort((a, b) => (calendarDay(b.salesDate) ?? 0) - (calendarDay(a.salesDate) ?? 0) || (b.number ?? 0) - (a.number ?? 0));
  }

  view(sale: ISale) {
    this.router.navigate(['/sale/view', sale.id]);
  }

  edit(sale: ISale) {
    this.router.navigate(['/sale/edit', sale.id]);
  }

  async delete(sale: ISale) {
    try {
      await this.notificationService.confirm({
        title: 'Eliminar venta',
        message: `¿Seguro que quieres eliminar la venta ${sale.name} (${this.describe(sale)})? Sus piezas dejarán de contar como vendidas.`,
        danger: true,
        acceptLabel: 'Sí, eliminar',
        cancelLabel: 'Cancelar',
      });
    } catch {
      return; // ha pulsado «Cancelar»
    }
    if (await this.operationsService.deleteSale(sale.id)) {
      this.notificationService.success({ header: 'Venta eliminada', message: `Se ha eliminado la venta ${sale.name}.` });
    }
    this.loadSales();
  }

  /** «Pendientes de gota (Azul océano) ×3, Posavasos (Azul y blanco) ×2». */
  private describe(sale: ISale): string {
    return (sale.products ?? []).map((line) => {
      const product = this.productService.findById(firstValue(line.product as string | string[]) ?? '');
      const variant = product?.variants?.find((item) => item.id === firstValue(line.productVariant as string | string[]));
      const name = product ? `${product.name}${variant ? ` (${variant.name})` : ''}` : '(producto eliminado)';
      return `${name} ×${formatNumber(line.units ?? 0, 0)}`;
    }).join(', ');
  }
}
