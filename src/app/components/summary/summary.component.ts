import { Component, OnInit } from '@angular/core';
import { MaterialService } from 'src/app/services/material.service';
import { OrderService } from 'src/app/services/order.service';
import { ProductService } from 'src/app/services/product.service';
import { PurchaseService } from 'src/app/services/purchase.service';
import { SaleService } from 'src/app/services/sale.service';
import { ToolService } from 'src/app/services/tool.service';
import { formatDaysFromToday, formatMoney } from 'src/libs/domain/numbers';
import { buildSummary, Summary, UPCOMING_ORDER_DAYS } from 'src/libs/domain/summary';
import { formatQuantity } from 'src/libs/domain/units';
import { IMaterial } from 'src/libs/types/material.interface';

@Component({
  selector: 'app-summary',
  templateUrl: './summary.component.html',
  styleUrls: ['./summary.component.css']
})
export class SummaryComponent implements OnInit {

  summary?: Summary;
  readonly upcomingDays = UPCOMING_ORDER_DAYS;
  readonly money = formatMoney;
  readonly fromToday = formatDaysFromToday;

  constructor(
    private readonly productService: ProductService,
    private readonly materialService: MaterialService,
    private readonly purchaseService: PurchaseService,
    private readonly toolService: ToolService,
    private readonly orderService: OrderService,
    private readonly saleService: SaleService,
  ) { }

  ngOnInit(): void {
    // Todas las cuentas están en el núcleo de dominio (src/libs/domain/summary.ts), probadas en tests/unit/domain.
    this.summary = buildSummary({
      purchases: this.purchaseService.getAll(),
      tools: this.toolService.getAll(),
      sales: this.saleService.getAll(),
      orders: this.orderService.getAll(),
      materials: this.materialService.getAll(),
      products: this.productService.getAll(),
      today: new Date(),
    });
  }

  stockOf(material: IMaterial): string {
    return formatQuantity(material.quantity || 0, material.priceCalculation);
  }
}
