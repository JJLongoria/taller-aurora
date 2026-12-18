import { Injectable } from '@angular/core';
import { roundMoney } from 'src/libs/domain/numbers';
import { estimatedCostOf, suggestedPriceOf, variantPricing, VariantPricing } from 'src/libs/domain/pricing';
import { IProduct, IProductVariant } from 'src/libs/types/product.interface';
import { BaseDataService } from './base-data.service';
import { IpcService } from './ipc.service';
import { MaterialService } from './material.service';
import { NotificationService } from './notification.service';
import { SettingsService } from './settings.service';
import { ToolService } from './tool.service';

@Injectable({
  providedIn: 'root'
})
export class ProductService extends BaseDataService<IProduct> {

  constructor(
    ipcService: IpcService,
    notificationService: NotificationService,
    private readonly materialService: MaterialService,
    private readonly toolService: ToolService,
    private readonly settingsService: SettingsService) {
    super(ipcService, notificationService, { channel: 'Products', label: 'productos' });
  }

  updateVariant(productId: string, productVariant: IProductVariant){
    const index = this.data.findIndex((product: IProduct) => product.id === productId);
    if (index < 0) {
      return;
    }
    if(!this.data[index].variants){
      this.data[index].variants = [];
    }
    const variantIndex = this.data[index].variants.findIndex((variant: IProductVariant) => variant.id === productVariant.id);
    if(variantIndex >= 0){
      this.data[index].variants[variantIndex] = productVariant;
    } else {
      this.data[index].variants.push(productVariant);
    }
    this.save();
  }

  /** Coste, coste con imprevistos, PVP sugerido y los materiales o herramientas que faltan. */
  variantPricing(variant: Pick<IProductVariant, 'materials' | 'tools'>): VariantPricing {
    return variantPricing(variant, this.materialService.getAll(), this.toolService.getAll(), this.settingsService.pricing);
  }

  calculateVariantCost(variant: IProductVariant) {
    return this.variantPricing(variant).cost;
  }

  calculateVariantEstimatedCost(variant: IProductVariant){
    return this.variantPricing(variant).estimatedCost;
  }

  calculateVariantPrice(variant: IProductVariant) {
    return this.variantPricing(variant).suggestedPrice;
  }

  /** Coste con imprevistos de un coste cualquiera, con los ajustes actuales. */
  estimatedCostOf(cost: number) {
    return estimatedCostOf(cost, this.settingsService.pricing);
  }

  /** PVP sugerido de un coste cualquiera, con los ajustes actuales. */
  suggestedPriceOf(cost: number) {
    return suggestedPriceOf(cost, this.settingsService.pricing);
  }

  private variantCosts(product: IProduct): number[] {
    return (product.variants ?? []).map((variant) => this.calculateVariantCost(variant));
  }

  getProductMaxCost(product: IProduct){
    const costs = this.variantCosts(product);
    return costs.length ? Math.max(...costs) : 0;
  }

  geProductMinCost(product: IProduct){
    const costs = this.variantCosts(product);
    return costs.length ? Math.min(...costs) : 0;
  }

  getProductAvgCost(product: IProduct){
    return roundMoney((this.getProductMaxCost(product) + this.geProductMinCost(product)) / 2);
  }
}
