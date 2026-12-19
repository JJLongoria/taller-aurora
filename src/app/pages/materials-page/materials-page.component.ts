import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FormControl } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ColumnDefinition } from 'src/app/components/datatable/datatable.component';
import { SelectItem } from 'src/app/inputs/select-input/select-input.component';
import { CategoryService } from 'src/app/services/category.service';
import { MaterialService } from 'src/app/services/material.service';
import { NotificationService } from 'src/app/services/notification.service';
import { OperationsService } from 'src/app/services/operations.service';
import { firstValue, formatPriceRange, formatQuantity, needsRestock } from 'src/libs/domain';
import { IMaterial } from 'src/libs/types/material.interface';

type MaterialView = 'all' | 'in-use' | 'restock' | 'out-of-stock' | 'obsolete';

@Component({
    selector: 'app-materials-page',
    templateUrl: './materials-page.component.html',
    styleUrls: ['./materials-page.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class MaterialsPageComponent implements OnInit, OnDestroy {

  materials: IMaterial[] = [];
  readonly columns: ColumnDefinition[] = [
    {
      name: 'name',
      label: 'Nombre',
      link: { href: '/material/view/:id', params: { id: 'id' } },
      subtitle: (row: IMaterial) => row.description,
    },
    {
      name: 'quantity',
      label: 'Tienes',
      transform: (row: IMaterial) => formatQuantity(row.quantity ?? 0, row.priceCalculation),
      badge: (row: IMaterial) => this.stockBadge(row),
      attributes: { style: 'white-space: nowrap;' },
    },
    {
      name: 'price',
      label: 'Precio',
      transform: (row: IMaterial) => formatPriceRange(row.lowPrice, row.highPrice, row.priceCalculation),
      attributes: { style: 'white-space: nowrap;' },
    },
    {
      name: 'categoryIds',
      label: 'Categorías',
      transform: (row: IMaterial) => (row.categoryIds ?? []).map((id) => this.categoryService.findById(id)?.name).filter(Boolean).join(', '),
    },
    {
      name: 'location',
      label: 'Dónde está',
    },
  ];
  readonly viewOptions: SelectItem[] = [
    { label: 'Todos', value: 'all' },
    { label: 'Los que uso (no en desuso)', value: 'in-use' },
    { label: 'Los que hay que comprar', value: 'restock' },
    { label: 'Agotados', value: 'out-of-stock' },
    { label: 'En desuso', value: 'obsolete' },
  ];
  readonly viewControl = new FormControl<string | string[] | null>(['all']);
  readonly searchText = (material: IMaterial) => [
    material.name, material.description, material.location, material.code,
    ...(material.categoryIds ?? []).map((id) => this.categoryService.findById(id)?.name),
  ];
  private readonly subscriptions = new Subscription();

  constructor(
    public readonly materialService: MaterialService,
    private readonly categoryService: CategoryService,
    private readonly notificationService: NotificationService,
    private readonly operationsService: OperationsService,
    private readonly router: Router
  ) { }

  ngOnInit(): void {
    this.loadMaterials();
    this.subscriptions.add(this.materialService.onLoad.subscribe(() => this.loadMaterials()));
    this.subscriptions.add(this.viewControl.valueChanges.subscribe(() => this.loadMaterials()));
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  loadMaterials() {
    const view = (firstValue(this.viewControl.value) ?? 'all') as MaterialView;
    const all = this.materialService.getAll();
    const filters: Record<MaterialView, (material: IMaterial) => boolean> = {
      'all': () => true,
      'in-use': (material) => !material.obsolete,
      'restock': (material) => !material.obsolete && needsRestock(material),
      'out-of-stock': (material) => !material.obsolete && (material.quantity ?? 0) <= 0,
      'obsolete': (material) => !!material.obsolete,
    };
    this.materials = all.filter(filters[view] ?? filters.all);
  }

  view(material: IMaterial) {
    this.router.navigate(['/material/view', material.id]);
  }

  edit(material: IMaterial) {
    this.router.navigate(['/material/edit', material.id]);
  }

  async delete(material: IMaterial) {
    const usedIn = this.operationsService.productsUsingMaterial(material.id).map((product) => `«${product.name}»`);
    const message = usedIn.length === 0
      ? `¿Seguro que quieres eliminar «${material.name}»?`
      : `«${material.name}» se usa en ${usedIn.length === 1 ? 'el producto' : 'los productos'} ${usedIn.join(', ')}. `
        + 'Si lo eliminas, su coste saldrá más barato de lo que es en realidad. '
        + 'Si ya no lo compras, mejor márcalo como «En desuso» en vez de eliminarlo.';
    try {
      await this.notificationService.confirm({
        title: 'Eliminar material',
        message,
        danger: true,
        acceptLabel: 'Sí, eliminar',
        cancelLabel: 'Cancelar',
      });
    } catch {
      return; // ha pulsado «Cancelar»
    }
    if (await this.materialService.removeById(material.id)) {
      this.notificationService.success({ header: 'Material eliminado', message: `Se ha eliminado «${material.name}».` });
    }
    this.loadMaterials();
  }

  private stockBadge(material: IMaterial) {
    if (material.obsolete) {
      return { text: 'En desuso', variant: 'secondary' as const };
    }
    if ((material.quantity ?? 0) <= 0) {
      return { text: 'Agotado', variant: 'danger' as const };
    }
    if (needsRestock(material)) {
      return { text: 'Quedan pocos', variant: 'warning' as const };
    }
    return undefined;
  }
}
