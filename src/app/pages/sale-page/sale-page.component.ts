import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FormArray, FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { DetailPage } from 'src/app/base/detail-page/detail-page';
import { OperationsService } from 'src/app/services/operations.service';
import { SaleService } from 'src/app/services/sale.service';
import { firstValue, formatMoney, fromDateInputValue, toDateInputValue } from 'src/libs/domain';
import { saleTotals } from 'src/libs/domain/sales';
import { IProductSale, ISale, ISaleInput } from 'src/libs/types/sale.interface';
import { CoreUtils } from 'src/libs/utils/core.utils';

/** Una línea de la venta: producto, variante, cuántas piezas y lo que te pagaron por ellas. */
function saleLine() {
  return new FormGroup({
    product: new FormControl<string | string[] | null>(null, [Validators.required]),
    productVariant: new FormControl<string | string[] | null>(null, [Validators.required]),
    units: new FormControl<number | null>(null, [Validators.required, Validators.min(1)]),
    price: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
    unitPrice: new FormControl<number | null>(null),
    profit: new FormControl<number | null>(null),
  });
}

@Component({
    selector: 'app-sale-page',
    templateUrl: './sale-page.component.html',
    styleUrls: ['./sale-page.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class SalePageComponent extends DetailPage implements OnInit {

  sale: ISaleInput = {} as ISaleInput;
  oldSale: ISaleInput = {} as ISaleInput;
  form = new FormGroup({
    id: new FormControl<string | null>(null),
    name: new FormControl<string | null>(null),
    products: new FormArray([saleLine()]),
    units: new FormControl<number | null>(null),
    price: new FormControl<number | null>(null),
    profit: new FormControl<number | null>(null),
    salesDate: new FormControl<string | null>(null, [Validators.required]),
  });

  readonly money = (value: number | null | undefined) => formatMoney(value ?? 0);

  get title(): string {
    if (this.action === 'new') {
      return 'Nueva venta';
    }
    return this.action === 'edit' ? 'Editar la venta ' + this.sale.name : 'Venta ' + this.sale.name;
  }

  get piecesText(): string {
    const units = this.form.controls.units.value || 0;
    return units === 1 ? '1 pieza' : `${units} piezas`;
  }

  constructor(
    private readonly saleService: SaleService,
    private readonly operationsService: OperationsService,
    private readonly activatedRoute: ActivatedRoute
  ) {
    super();
  }

  ngOnInit(): void {
    this.action = this.activatedRoute.snapshot.paramMap.get('action') || 'new';
    const id = this.activatedRoute.snapshot.paramMap.get('id');
    if (id) {
      const found = this.saleService.findById(id);
      this.sale = found ? CoreUtils.clone(found) : {} as ISaleInput;
      setTimeout(() => {
        this.mapSaleToForm();
      }, 20);
      return;
    }
    this.startNewSale();
    // Desde la ficha de un producto («Apuntar venta»): la variante ya elegida.
    const query = this.activatedRoute.snapshot.queryParamMap;
    const product = query.get('product');
    const variant = query.get('variant');
    if (product && variant) {
      // Como al abrir una venta: los buscadores tienen que estar ya listos.
      setTimeout(() => {
        const line = this.form.controls.products.at(0);
        line.controls.product.setValue(product);
        line.controls.productVariant.setValue(variant);
      }, 20);
    }
  }

  /** Una venta nueva es casi siempre de hoy. */
  private startNewSale() {
    this.form.controls.salesDate.setValue(toDateInputValue(new Date()));
  }

  

  async save(createNew: boolean) {
    if (!this.formIsReady()) {
      return;
    }
    this.mapFormToSale();
    const sale = this.sale as ISale;
    // Las unidades vendidas de cada variante se recalculan con todas las ventas (L3, L4).
    if (!await this.operationsService.saveSale(sale, this.isNewAction)) {
      return; // no se ha guardado: ya se ha avisado y el formulario sigue como estaba
    }
    if (createNew) {
      this.sale = {} as ISaleInput;
      this.oldSale = {} as ISaleInput;
      this.form.reset();
      this.form.controls.products.clear();
      this.form.controls.products.push(saleLine());
      this.startNewSale();
    }
    this.afterSave('Venta guardada', `La venta ${sale.name} está guardada.`, createNew);
  }

  private mapSaleToForm() {
    this.form.controls.products.clear();
    this.sale.products?.forEach(() => this.form.controls.products.push(saleLine()));
    this.oldSale = CoreUtils.clone(this.sale);
    this.form.patchValue({
      id: this.sale.id,
      name: this.sale.name,
      units: this.sale.units,
      price: this.sale.price,
      profit: this.sale.profit,
      salesDate: toDateInputValue(this.sale.salesDate) || null,
      products: this.sale.products?.map((product: IProductSale) => {
        return {
          product: product.product,
          productVariant: product.productVariant,
          units: product.units,
          price: product.price,
          unitPrice: product.unitPrice,
          profit: product.profit,
        };
      }),
    });
  }

  private mapFormToSale() {
    this.sale = {
      id: this.sale.id,
      name: this.sale.name,
      number: this.sale.number,
      products: this.form.controls.products.controls?.map((control: any) => {
        return {
          product: firstValue(control.controls.product.value) || '',
          productVariant: firstValue(control.controls.productVariant.value) || '',
          units: control.controls.units.value || 0,
          price: control.controls.price.value || 0,
          unitPrice: control.controls.unitPrice.value || 0,
          profit: control.controls.profit.value || 0,
        };
      }) || [],
      units: this.form.controls.units.value || 0,
      price: this.form.controls.price.value || 0,
      profit: this.form.controls.profit.value || 0,
      salesDate: fromDateInputValue(this.form.controls.salesDate.value) ?? fromDateInputValue(new Date())!,
    };
  }

  edit() {
    this.action = 'edit';
    setTimeout(() => {
      this.mapSaleToForm();
    }, 20);
  }

  addProduct() {
    this.form.controls.products.push(saleLine());
  }

  removeProduct(index: number) {
    this.form.controls.products.removeAt(index);
    this.form.markAsDirty();
    this.updatePrices();
  }

  onProductChange(){
    this.updatePrices();
  }

  updatePrices(){
    const totals = saleTotals(this.form.controls.products.controls.map((control) => control.value));
    this.form.controls.units.setValue(totals.units);
    this.form.controls.profit.setValue(totals.profit);
    this.form.controls.price.setValue(totals.price);
  }
}
