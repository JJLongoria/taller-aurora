import { Component, ElementRef, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Subscription } from 'rxjs';
import { confirmLeaveWithoutSaving, formIsReady } from 'src/app/base/detail-page/form-check';
import { LeavablePage } from 'src/app/base/detail-page/unsaved-changes.guard';
import { NotificationService } from 'src/app/services/notification.service';
import { SettingsService } from 'src/app/services/settings.service';
import { formatMoney } from 'src/libs/domain/numbers';
import { DEFAULT_PRICING, estimatedCostOf, PRICING_LIMITS, PricingSettings, suggestedPriceOf } from 'src/libs/domain/pricing';

/** Coste de la pieza de ejemplo que se usa para explicar los ajustes. */
const EXAMPLE_COST = 10;

@Component({
    selector: 'app-settings-page',
    templateUrl: './settings-page.component.html',
    styleUrls: ['./settings-page.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class SettingsPageComponent implements OnInit, OnDestroy, LeavablePage {

  readonly limits = PRICING_LIMITS;
  readonly defaults = DEFAULT_PRICING;
  readonly exampleCost = formatMoney(EXAMPLE_COST);
  loading = true;

  form = new FormGroup({
    contingencyPercent: new FormControl<number | null>(null, [
      Validators.required, Validators.min(PRICING_LIMITS.contingencyPercent.min), Validators.max(PRICING_LIMITS.contingencyPercent.max),
    ]),
    markup: new FormControl<number | null>(null, [
      Validators.required, Validators.min(PRICING_LIMITS.markup.min), Validators.max(PRICING_LIMITS.markup.max),
    ]),
  });

  private subscription?: Subscription;

  constructor(
    private readonly settingsService: SettingsService,
    private readonly notificationService: NotificationService,
    private readonly host: ElementRef<HTMLElement>,
  ) { }

  ngOnInit(): void {
    if (this.settingsService.isDataLoaded) {
      this.load();
    } else {
      this.subscription = this.settingsService.onLoad.subscribe(() => this.load());
    }
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  private load() {
    this.form.reset(this.settingsService.pricing);
    this.loading = false;
  }

  /** Lo que se escribe en el formulario, o los valores actuales si aún no es válido. */
  private get draft(): PricingSettings {
    const current = this.settingsService.pricing;
    return this.form.valid
      ? { contingencyPercent: this.form.value.contingencyPercent ?? current.contingencyPercent, markup: this.form.value.markup ?? current.markup }
      : current;
  }

  get exampleEstimated(): string {
    return formatMoney(estimatedCostOf(EXAMPLE_COST, this.draft));
  }

  get examplePrice(): string {
    return formatMoney(suggestedPriceOf(EXAMPLE_COST, this.draft));
  }

  get isDefault(): boolean {
    const draft = this.draft;
    return draft.contingencyPercent === DEFAULT_PRICING.contingencyPercent && draft.markup === DEFAULT_PRICING.markup;
  }

  async save() {
    if (!formIsReady(this.form, this.host.nativeElement, this.notificationService)) {
      return;
    }
    const saved = await this.settingsService.savePricing(this.draft);
    if (saved) {
      this.form.markAsPristine();
      this.notificationService.success({
        header: 'Ajustes guardados',
        message: 'Los costes y PVP sugeridos de los productos ya usan los valores nuevos.',
      });
    }
  }

  restoreDefaults() {
    this.form.reset({ ...DEFAULT_PRICING });
    // Aún no se ha guardado: si sale sin guardar, se le pregunta.
    this.form.markAsDirty();
  }

  /** Salir con cambios sin guardar pregunta antes (también al ir a la ayuda). */
  async canLeave(): Promise<boolean> {
    return !this.form.dirty || confirmLeaveWithoutSaving(this.notificationService);
  }
}
