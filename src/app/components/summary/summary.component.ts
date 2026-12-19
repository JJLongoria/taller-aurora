import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { ClientService } from 'src/app/services/client.service';
import { MaterialService } from 'src/app/services/material.service';
import { OrderService } from 'src/app/services/order.service';
import { ProductService } from 'src/app/services/product.service';
import { PurchaseService } from 'src/app/services/purchase.service';
import { SaleService } from 'src/app/services/sale.service';
import { ToolService } from 'src/app/services/tool.service';
import { formatBirthday, upcomingBirthdays, UpcomingBirthday } from 'src/libs/domain/clients';
import { formatDay } from 'src/libs/domain/dates';
import { formatDaysFromToday, formatMoney } from 'src/libs/domain/numbers';
import { buildSummary, DueOrder, firstSteps, FirstStepKey, FirstSteps, Summary, UPCOMING_ORDER_DAYS } from 'src/libs/domain/summary';
import { formatQuantity } from 'src/libs/domain/units';
import { IMaterial } from 'src/libs/types/material.interface';

/** Lo que se enseña de cada primer paso. */
interface StepText {
  title: string;
  text: string;
  action?: { label: string; href: string };
}

const STEP_TEXTS: Record<FirstStepKey, StepText> = {
  materials: {
    title: 'Apunta tus materiales',
    text: 'Resina, pigmentos, ganchos... con lo que tienes y lo que te costaron.',
    action: { label: 'Nuevo material', href: '/material/new' },
  },
  tools: {
    title: 'Apunta tus herramientas, si quieres',
    text: 'Moldes, pistola de calor... Lo que te costaron se reparte entre las piezas que haces con ellas.',
    action: { label: 'Nueva herramienta', href: '/tool/new' },
  },
  products: {
    title: 'Crea tus productos',
    text: 'Cada producto con sus variantes (colores, tamaños...) y lo que lleva una pieza. Así sabrás lo que te cuesta y qué precio ponerle.',
    action: { label: 'Nuevo producto', href: '/product/new' },
  },
  activity: {
    title: 'Y ya puedes apuntar tus compras, ventas y encargos',
    text: 'Cada compra suma a lo que tienes; cada pieza hecha o encargo entregado, lo resta.',
  },
};

/** La pantalla de inicio: qué hay que hacer hoy, qué falta por comprar y cómo va el dinero (U12, U13). */
@Component({
    selector: 'app-summary',
    templateUrl: './summary.component.html',
    styleUrls: ['./summary.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class SummaryComponent implements OnInit {

  summary?: Summary;
  steps?: FirstSteps;
  /** Retrasados primero y luego los de los próximos días. */
  ordersToDeliver: DueOrder[] = [];
  /** Clientes que cumplen años esta semana: solo se enseñan si hay alguno. */
  birthdays: UpcomingBirthday[] = [];
  readonly birthdayDate = formatBirthday;
  readonly stepTexts = STEP_TEXTS;
  readonly upcomingDays = UPCOMING_ORDER_DAYS;
  readonly money = formatMoney;
  readonly day = (value: Date | string) => formatDay(value);
  hasMaterials = false;

  constructor(
    private readonly productService: ProductService,
    private readonly materialService: MaterialService,
    private readonly purchaseService: PurchaseService,
    private readonly toolService: ToolService,
    private readonly orderService: OrderService,
    private readonly saleService: SaleService,
    private readonly clientService: ClientService,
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
    this.ordersToDeliver = [...this.summary.overdueOrders, ...this.summary.upcomingOrders];
    this.birthdays = upcomingBirthdays(this.clientService.getAll(), new Date());
    this.hasMaterials = this.materialService.getAll().length > 0;
    this.steps = firstSteps({
      materials: this.materialService.getAll().length,
      tools: this.toolService.getAll().length,
      products: this.productService.getAll().length,
      activity: this.purchaseService.getAll().length + this.saleService.getAll().length + this.orderService.getAll().length,
    });
  }

  clientName(due: DueOrder): string {
    return this.clientService.findById(due.order.client)?.name || 'Sin cliente';
  }

  /** «Retrasado 2 días», «Para hoy», «Mañana», «En 3 días». */
  dueText(due: DueOrder): string {
    if (due.days < 0) {
      return `Retrasado ${-due.days} ${due.days === -1 ? 'día' : 'días'}`;
    }
    if (due.days === 0) {
      return 'Para hoy';
    }
    const text = formatDaysFromToday(due.days);
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  /** «¡Hoy!», «Mañana», «En 3 días». */
  birthdayText(upcoming: UpcomingBirthday): string {
    if (upcoming.days === 0) {
      return '¡Hoy!';
    }
    const text = formatDaysFromToday(upcoming.days);
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  dueVariant(due: DueOrder): string {
    return due.days < 0 ? 'danger' : due.days === 0 ? 'warning' : 'info';
  }

  stockOf(material: IMaterial): string {
    return formatQuantity(material.quantity || 0, material.priceCalculation);
  }

  thresholdOf(material: IMaterial): string {
    return formatQuantity(material.minThreshold || 0, material.priceCalculation);
  }
}
