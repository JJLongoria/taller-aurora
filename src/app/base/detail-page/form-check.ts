import { AbstractControl } from '@angular/forms';
import { NotificationService } from 'src/app/services/notification.service';

/** Los componentes de campo: su atributo `label` (o su `<label>`) es el nombre del campo. */
const FIELD_SELECTOR = '[label], app-text-input, app-number-input, app-search-input, app-select-input, app-date-input, app-textarea-input';

/**
 * Antes de guardar: si falta algo, dice qué campos y lleva al primero, en lugar de dejar el
 * botón apagado sin explicar por qué (U18). `root` es el elemento donde buscar los campos (la
 * página o el formulario de una ventana). Devuelve si el formulario está listo.
 */
export function formIsReady(form: AbstractControl, root: HTMLElement | undefined, notifications: NotificationService): boolean {
  if (form.valid) {
    return true;
  }
  form.markAllAsTouched();
  // Los mensajes de cada campo salen al marcarlo como tocado: se buscan en el siguiente ciclo.
  setTimeout(() => {
    const fields = root ? invalidFields(root) : [];
    const names = [...new Set(fields.map(fieldName).filter((name) => !!name))];
    notifications.error({
      header: 'Falta algo por rellenar',
      message: names.length > 0
        ? `Revisa ${names.length === 1 ? 'este campo' : 'estos campos'}: ${names.join(', ')}.`
        : 'Revisa los campos marcados en rojo.',
    });
    const first = fields[0];
    first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    first?.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea')?.focus({ preventScroll: true });
  });
  return false;
}

/** Los campos con un mensaje de error a la vista, en el orden de la página. */
function invalidFields(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>('.field-error'))
    .map((error) => error.parentElement?.closest<HTMLElement>(FIELD_SELECTOR) || error.parentElement)
    .filter((field): field is HTMLElement => !!field);
}

function fieldName(field: HTMLElement): string {
  const label = field.getAttribute('label') || field.querySelector('label')?.textContent || '';
  return label.replace('*', '').trim();
}

/** «¿Salir sin guardar?»: se resuelve a `true` si quiere salir igualmente. */
export async function confirmLeaveWithoutSaving(notifications: NotificationService): Promise<boolean> {
  try {
    await notifications.confirm({
      title: '¿Salir sin guardar?',
      message: 'Has cambiado cosas que todavía no están guardadas. Si sales ahora, se perderán.',
      danger: true,
      acceptLabel: 'Salir sin guardar',
      cancelLabel: 'Seguir aquí',
    });
    return true;
  } catch {
    return false; // ha pulsado «Seguir aquí»
  }
}
