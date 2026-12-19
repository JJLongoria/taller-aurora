import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ColumnDefinition } from 'src/app/components/datatable/datatable.component';
import { MaterialService } from 'src/app/services/material.service';
import { NotificationService } from 'src/app/services/notification.service';
import { OperationsService } from 'src/app/services/operations.service';
import { PurchaseService } from 'src/app/services/purchase.service';
import { calendarDay, formatPurchaseQuantity } from 'src/libs/domain';
import { IPurchase } from 'src/libs/types/purchase.interface';

@Component({
    selector: 'app-purchases-page',
    templateUrl: './purchases-page.component.html',
    styleUrls: ['./purchases-page.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class PurchasesPageComponent implements OnInit, OnDestroy {

  purchases: IPurchase[] = [];
  readonly columns: ColumnDefinition[] = [
    { name: 'date', label: 'Fecha', type: 'date', attributes: { style: 'white-space: nowrap;' } },
    {
      name: 'materials',
      label: 'Qué compraste',
      link: { href: '/purchase/view/:id', params: { id: 'id' } },
      transform: (row: IPurchase) => this.materialNames(row) || '(sin materiales)',
      subtitle: (row: IPurchase) => row.description,
    },
    { name: 'seller', label: 'Tienda', transform: (row: IPurchase) => row.seller?.name ?? '' },
    { name: 'quantity', label: 'Cantidad', transform: (row: IPurchase) => formatPurchaseQuantity(row), attributes: { style: 'white-space: nowrap;' } },
    { name: 'totalPrice', label: 'Total', type: 'money' },
    { name: 'name', label: 'Nº', attributes: { class: 'text-secondary' } },
  ];
  readonly searchText = (purchase: IPurchase) => [purchase.name, purchase.description, purchase.seller?.name, this.materialNames(purchase)];
  private readonly subscriptions = new Subscription();

  constructor(
    public readonly purchaseService: PurchaseService,
    private readonly materialService: MaterialService,
    private readonly notificationService: NotificationService,
    private readonly operationsService: OperationsService,
    private readonly router: Router
  ) { }

  ngOnInit(): void {
    this.loadPurchases();
    this.subscriptions.add(this.purchaseService.onLoad.subscribe(() => this.loadPurchases()));
    this.subscriptions.add(this.materialService.onLoad.subscribe(() => this.loadPurchases()));
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  /** Las más recientes primero. */
  loadPurchases() {
    this.purchases = [...this.purchaseService.getAll()]
      .sort((a, b) => (calendarDay(b.date) ?? 0) - (calendarDay(a.date) ?? 0) || (b.number ?? 0) - (a.number ?? 0));
  }

  view(purchase: IPurchase) {
    this.router.navigate(['/purchase/view', purchase.id]);
  }

  edit(purchase: IPurchase) {
    this.router.navigate(['/purchase/edit', purchase.id]);
  }

  async delete(purchase: IPurchase) {
    try {
      await this.notificationService.confirm({
        title: 'Eliminar compra',
        message: `¿Seguro que quieres eliminar la compra de ${this.materialNames(purchase) || 'materiales'} (${purchase.name})? `
          + 'Lo que sumó a la cantidad que tienes se restará.',
        danger: true,
        acceptLabel: 'Sí, eliminar',
        cancelLabel: 'Cancelar',
      });
    } catch {
      return; // ha pulsado «Cancelar»
    }
    if (await this.operationsService.deletePurchase(purchase.id)) {
      this.notificationService.success({ header: 'Compra eliminada', message: `Se ha eliminado la compra ${purchase.name}.` });
    }
    this.loadPurchases();
  }

  private materialNames(purchase: IPurchase): string {
    return (purchase.materialIds ?? []).map((id) => this.materialService.findById(id)?.name ?? '(material eliminado)').join(', ');
  }
}
