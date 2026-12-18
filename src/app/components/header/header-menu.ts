export interface MenuItem {
  route: string;
  label: string;
  icon: string;
}

/** Secciones del menú. Las fichas («/material/view/...») cuentan como su sección («/materials»). */
export const MAIN_MENU: readonly MenuItem[] = [
  { route: 'materials', label: 'Materiales', icon: 'inventory-management.svg' },
  { route: 'tools', label: 'Herramientas', icon: 'tool-kit.svg' },
  { route: 'purchases', label: 'Compras', icon: 'buy.svg' },
  { route: 'products', label: 'Productos', icon: 'product-list.svg' },
  { route: 'clients', label: 'Clientes', icon: 'account.svg' },
  { route: 'orders', label: 'Encargos', icon: 'transaction-order.svg' },
  { route: 'sales', label: 'Ventas', icon: 'sales.svg' },
];

export const SECONDARY_MENU: readonly MenuItem[] = [
  { route: 'backups', label: 'Copias', icon: 'backup.svg' },
  { route: 'settings', label: 'Ajustes', icon: 'settings.svg' },
  { route: 'help', label: 'Ayuda', icon: 'help.svg' },
];

/** Sección del menú a la que pertenece una dirección: «/material/view/x» → «materials». */
export function sectionOf(url: string): string {
  const first = url.replace(/^[#/]+/, '').split(/[/?#]/)[0];
  const all = [...MAIN_MENU, ...SECONDARY_MENU].map((item) => item.route);
  return all.find((route) => route === first || route === `${first}s`) ?? '';
}
