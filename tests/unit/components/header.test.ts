import { describe, expect, it } from 'vitest';
import { MAIN_MENU, SECONDARY_MENU, sectionOf } from 'src/app/components/header/header-menu';

describe('menú: sección activa (U11)', () => {
  it('marca la lista y también sus fichas', () => {
    expect(sectionOf('/materials')).toBe('materials');
    expect(sectionOf('/material/view/abc')).toBe('materials');
    expect(sectionOf('/purchase/new')).toBe('purchases');
    expect(sectionOf('/order/edit/x?y=1')).toBe('orders');
    expect(sectionOf('/client/view/x')).toBe('clients');
    expect(sectionOf('/sale/view/x')).toBe('sales');
    expect(sectionOf('/tool/edit/x')).toBe('tools');
    expect(sectionOf('/product/new')).toBe('products');
  });

  it('las secciones que no son listas y el inicio', () => {
    expect(sectionOf('/help/materials')).toBe('help');
    expect(sectionOf('/backups')).toBe('backups');
    expect(sectionOf('/settings')).toBe('settings');
    expect(sectionOf('/')).toBe('');
    expect(sectionOf('')).toBe('');
    expect(sectionOf('/no-existe')).toBe('');
  });

  it('cada entrada del menú se reconoce a sí misma', () => {
    for (const item of [...MAIN_MENU, ...SECONDARY_MENU]) expect(sectionOf(`/${item.route}`)).toBe(item.route);
  });
});
