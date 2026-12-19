import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FormControl } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ColumnDefinition } from 'src/app/components/datatable/datatable.component';
import { SelectItem } from 'src/app/inputs/select-input/select-input.component';
import { NotificationService } from 'src/app/services/notification.service';
import { OperationsService } from 'src/app/services/operations.service';
import { ToolService } from 'src/app/services/tool.service';
import { firstValue, formatMoney, formatNumber, toolUseCost } from 'src/libs/domain';
import { ITool } from 'src/libs/types/tool.interface';

type ToolView = 'all' | 'not-amortized' | 'amortized' | 'broken';

@Component({
    selector: 'app-tools-page',
    templateUrl: './tools-page.component.html',
    styleUrls: ['./tools-page.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ToolsPageComponent implements OnInit, OnDestroy {

  tools: ITool[] = [];
  readonly columns: ColumnDefinition[] = [
    {
      name: 'name',
      label: 'Nombre',
      link: { href: '/tool/view/:id', params: { id: 'id' } },
      subtitle: (row: ITool) => row.description,
    },
    { name: 'price', label: 'Te costó', type: 'money' },
    {
      name: 'usePrice',
      label: 'Coste por uso',
      transform: (row: ITool) => formatMoney(toolUseCost(row)),
    },
    {
      name: 'uses',
      label: 'Usos',
      transform: (row: ITool) => row.amortizationUses
        ? `${formatNumber(row.uses ?? 0, 0)} de ${formatNumber(row.amortizationUses, 0)}`
        : formatNumber(row.uses ?? 0, 0),
      badge: (row: ITool) => row.broken
        ? { text: 'Rota o en desuso', variant: 'secondary' }
        : row.amortized ? { text: 'Ya amortizada', variant: 'success' } : undefined,
      attributes: { style: 'white-space: nowrap;' },
    },
    { name: 'location', label: 'Dónde está' },
  ];
  readonly viewOptions: SelectItem[] = [
    { label: 'Todas', value: 'all' },
    { label: 'Sin amortizar', value: 'not-amortized' },
    { label: 'Ya amortizadas', value: 'amortized' },
    { label: 'Rotas o en desuso', value: 'broken' },
  ];
  readonly viewControl = new FormControl<string | string[] | null>(['all']);
  readonly searchText = (tool: ITool) => [tool.name, tool.description, tool.location];
  private readonly subscriptions = new Subscription();

  constructor(
    public readonly toolService: ToolService,
    private readonly notificationService: NotificationService,
    private readonly operationsService: OperationsService,
    private readonly router: Router
  ) { }

  ngOnInit(): void {
    this.loadTools();
    this.subscriptions.add(this.toolService.onLoad.subscribe(() => this.loadTools()));
    this.subscriptions.add(this.viewControl.valueChanges.subscribe(() => this.loadTools()));
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  loadTools() {
    const view = (firstValue(this.viewControl.value) ?? 'all') as ToolView;
    const filters: Record<ToolView, (tool: ITool) => boolean> = {
      'all': () => true,
      'not-amortized': (tool) => !tool.amortized && !tool.broken,
      'amortized': (tool) => !!tool.amortized,
      'broken': (tool) => !!tool.broken,
    };
    this.tools = this.toolService.getAll().filter(filters[view] ?? filters.all);
  }

  view(tool: ITool) {
    this.router.navigate(['/tool/view', tool.id]);
  }

  edit(tool: ITool) {
    this.router.navigate(['/tool/edit', tool.id]);
  }

  async delete(tool: ITool) {
    const usedIn = this.operationsService.productsUsingTool(tool.id).map((product) => `«${product.name}»`);
    const message = usedIn.length === 0
      ? `¿Seguro que quieres eliminar «${tool.name}»?`
      : `«${tool.name}» se usa en ${usedIn.length === 1 ? 'el producto' : 'los productos'} ${usedIn.join(', ')}. `
        + 'Si la eliminas, su coste dejará de incluirla. '
        + 'Si está rota o ya no la usas, mejor márcala «En desuso» en vez de eliminarla.';
    try {
      await this.notificationService.confirm({
        title: 'Eliminar herramienta',
        message,
        danger: true,
        acceptLabel: 'Sí, eliminar',
        cancelLabel: 'Cancelar',
      });
    } catch {
      return; // ha pulsado «Cancelar»
    }
    if (await this.toolService.removeById(tool.id)) {
      this.notificationService.success({ header: 'Herramienta eliminada', message: `Se ha eliminado «${tool.name}».` });
    }
    this.loadTools();
  }
}
