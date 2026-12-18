import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { BaseDataService } from 'src/app/services/base-data.service';
import { CategoryService } from 'src/app/services/category.service';
import { ClientService } from 'src/app/services/client.service';
import { MaterialService } from 'src/app/services/material.service';
import { OrderService } from 'src/app/services/order.service';
import { ProductService } from 'src/app/services/product.service';
import { PurchaseService } from 'src/app/services/purchase.service';
import { SaleService } from 'src/app/services/sale.service';
import { SettingsService } from 'src/app/services/settings.service';
import { ToolService } from 'src/app/services/tool.service';

@Component({
  selector: 'app-home-page',
  templateUrl: './home-page.component.html',
  styleUrls: ['./home-page.component.css']
})
export class HomePageComponent implements OnInit, OnDestroy {

  loading = true;

  private readonly services: BaseDataService<any>[];
  private readonly subscriptions: Subscription[] = [];

  constructor(
    materialService: MaterialService,
    categoryService: CategoryService,
    clientService: ClientService,
    orderService: OrderService,
    productService: ProductService,
    purchaseService: PurchaseService,
    toolService: ToolService,
    saleService: SaleService,
    settingsService: SettingsService,
  ) {
    this.services = [materialService, categoryService, clientService, orderService, productService, purchaseService, toolService, saleService, settingsService];
  }

  ngOnInit(): void {
    // El resumen se calcula cuando están **todas** las listas cargadas; si no, saldría con ceros (L18).
    this.services.forEach((service) => this.subscriptions.push(service.onLoad.subscribe(() => this.updateLoading())));
    this.updateLoading();
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach((subscription) => subscription.unsubscribe());
  }

  private updateLoading() {
    this.loading = !this.services.every((service) => service.isDataLoaded);
  }
}
