import { Directive, ElementRef, inject } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { NotificationService } from 'src/app/services/notification.service';
import { confirmLeaveWithoutSaving, formIsReady } from './form-check';

/**
 * Lo común a las fichas (material, herramienta, compra, producto, cliente, encargo y venta):
 * en qué modo están, comprobar el formulario antes de guardar, avisar al guardar y no perder
 * cambios sin querer al salir (U18, U26).
 */
@Directive()
export abstract class DetailPage {

  /** `new`, `edit` o `view`, según la ruta («/material/edit/:id»). */
  action = 'new';
  abstract form: AbstractControl;

  protected readonly notifications = inject(NotificationService);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  /** Ya se ha guardado o se ha decidido salir: no hay que volver a preguntar. */
  private leaving = false;

  get isViewAction() {
    return this.action === 'view';
  }

  get isEditAction() {
    return this.action === 'edit';
  }

  get isNewAction() {
    return this.action === 'new';
  }

  /** Hay cambios escritos que se perderían al salir. */
  hasUnsavedChanges(): boolean {
    return !this.leaving && !this.isViewAction && (this.form.dirty || this.hasOtherChanges());
  }

  /** Cambios que no están en el formulario (por ejemplo, una foto nueva). */
  protected hasOtherChanges(): boolean {
    return false;
  }

  /**
   * Si hay cambios sin guardar, pregunta antes de salir. Lo usan «Cancelar» y el guard de las rutas
   * (salir con el menú). Si sale, deshace lo pendiente (por ejemplo, borra la foto nueva sin guardar).
   */
  async canLeave(): Promise<boolean> {
    if (this.hasUnsavedChanges() && !await confirmLeaveWithoutSaving(this.notifications)) {
      return false;
    }
    if (!this.leaving && !this.isViewAction) {
      this.discardChanges();
    }
    this.leaving = true;
    return true;
  }

  /** «Cancelar» o «Volver»: a la pantalla de antes, preguntando si hay algo sin guardar. */
  async back() {
    if (await this.canLeave()) {
      window.history.back();
    }
  }

  /** Lo que hay que deshacer al salir sin guardar. Las fichas con foto borran la nueva. */
  protected discardChanges(): void { }

  /** Antes de guardar: si falta algo, dice qué y lleva al primer campo (U18). */
  protected formIsReady(): boolean {
    return formIsReady(this.form, this.host.nativeElement, this.notifications);
  }

  /** Tras guardar bien: avisa y vuelve a la pantalla de antes (o deja el formulario listo para otro). */
  protected afterSave(header: string, message: string, createNew = false) {
    this.notifications.success({ header, message });
    if (createNew) {
      this.leaving = false;
      this.form.markAsPristine();
      this.form.markAsUntouched();
      return;
    }
    this.leaving = true;
    window.history.back();
  }
}
