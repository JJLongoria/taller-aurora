import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ColumnDefinition } from 'src/app/components/datatable/datatable.component';
import { NotificationService } from 'src/app/services/notification.service';
import { ProductService } from 'src/app/services/product.service';
import { formatMoneyRange, formatNumber, toNumber } from 'src/libs/domain';
import { IProduct } from 'src/libs/types/product.interface';

@Component({
    selector: 'app-products-page',
    templateUrl: './products-page.component.html',
    styleUrls: ['./products-page.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ProductsPageComponent implements OnInit, OnDestroy {

  products: IProduct[] = [];
  readonly columns: ColumnDefinition[] = [
    {
      name: 'name',
      label: 'Nombre',
      link: { href: '/product/view/:id', params: { id: 'id' } },
      subtitle: (row: IProduct) => row.description,
    },
    { name: 'variants', label: 'Variantes', transform: (row: IProduct) => formatNumber(row.variants?.length ?? 0, 0) },
    {
      name: 'cost',
      label: 'Coste',
      transform: (row: IProduct) => formatMoneyRange((row.variants ?? []).map((variant) => this.productService.variantPricing(variant).cost)),
      attributes: { style: 'white-space: nowrap;' },
    },
    {
      name: 'suggestedPrice',
      label: 'PVP sugerido',
      transform: (row: IProduct) => formatMoneyRange((row.variants ?? []).map((variant) => this.productService.variantPricing(variant).suggestedPrice)),
      attributes: { style: 'white-space: nowrap;' },
    },
    { name: 'unitsProduced', label: 'Hechas', transform: (row: IProduct) => formatNumber(this.sum(row, 'unitsProduced'), 0) },
    { name: 'unitsSold', label: 'Vendidas', transform: (row: IProduct) => formatNumber(this.sum(row, 'unitsSold'), 0) },
  ];
  readonly searchText = (product: IProduct) => [product.name, product.description, ...(product.variants ?? []).map((variant) => variant.name)];
  private readonly subscriptions = new Subscription();

  constructor(
    public readonly productService: ProductService,
    private readonly notificationService: NotificationService,
    private readonly router: Router
  ) { }

  ngOnInit(): void {
    this.loadProducts();
    this.subscriptions.add(this.productService.onLoad.subscribe(() => this.loadProducts()));
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  loadProducts() {
    this.products = [...this.productService.getAll()];
  }

  view(product: IProduct) {
    this.router.navigate(['/product/view', product.id]);
  }

  edit(product: IProduct) {
    this.router.navigate(['/product/edit', product.id]);
  }

  async delete(product: IProduct) {
    try {
      await this.notificationService.confirm({
        title: 'Eliminar producto',
        message: `¿Seguro que quieres eliminar «${product.name}» y todas sus variantes? `
          + 'Las ventas y los encargos que ya tienes apuntados no se borran.',
        danger: true,
        acceptLabel: 'Sí, eliminar',
        cancelLabel: 'Cancelar',
      });
    } catch {
      return; // ha pulsado «Cancelar»
    }
    if (await this.productService.removeById(product.id)) {
      this.notificationService.success({ header: 'Producto eliminado', message: `Se ha eliminado «${product.name}».` });
    }
    this.loadProducts();
  }

  private sum(product: IProduct, field: 'unitsProduced' | 'unitsSold'): number {
    return (product.variants ?? []).reduce((total, variant) => total + toNumber(variant[field]), 0);
  }
}
