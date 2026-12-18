import { expect, Page, test } from '@playwright/test';
import { createSandbox, goTo, launchApp, numberInput, pickFromSearch, readList, readStockMovements, removeSandbox, rowAction, Sandbox, seedData, expectNoAppErrors, clickNew } from './app';

// Recorridos principales de la Fase 1: que los números (stock, costes, PVP, ventas) salgan bien de punta a punta.

const material = (values: Record<string, unknown>) => ({
  code: '', description: '', lowPrice: 0, highPrice: 0, priceCalculation: 'g', image: '', qr: '', categoryIds: [],
  quantity: 0, location: '', minThreshold: 0, obsolete: false, ...values,
});

const RESIN = material({ id: 'resina', name: 'Resina epoxi', lowPrice: 0.02, highPrice: 0.025, quantity: 1000 });
const RINGS = material({ id: 'anilla', name: 'Anillas', priceCalculation: 'u', lowPrice: 0.1, highPrice: 0.1, quantity: 10 });
const MOLD = {
  id: 'molde', name: 'Molde de gota', description: '', price: 5, location: '', electric: false, power: 0, consumption: 0,
  amortizationUses: 10, usePrice: 0.5, amortized: false, uses: 0, broken: false, image: '',
};
// Coste: 50 g × 0,025 + 2 × 0,10 + 0,50 = 1,95 €. Con imprevistos (10 %): 2,15 €. PVP (× 3): 6,44 €.
const EARRINGS = {
  id: 'pendientes', name: 'Pendientes', description: '', image: '',
  variants: [{
    id: 'gota-azul', name: 'Gota azul', description: '', image: '', tools: ['molde'],
    materials: [
      { materialId: 'resina', scale: 'g', quantity: 50, normalizedQuantity: 50 },
      { materialId: 'anilla', scale: 'u', quantity: 2, normalizedQuantity: 2 },
    ],
  }],
};
const WORKSHOP = {
  'materials.json': [RESIN, RINGS],
  'tools.json': [MOLD],
  'products.json': [EARRINGS],
};

let sandbox: Sandbox;

test.beforeEach(() => {
  sandbox = createSandbox();
});

test.afterEach(() => {
  removeSandbox(sandbox);
  expectNoAppErrors();
});

const save = (page: Page, text = 'Guardar') => page.getByRole('button', { name: text, exact: true }).click();
const tableRow = (page: Page, text: string) => page.locator('app-datatable tbody tr', { hasText: text }).first();

async function openVariant(page: Page) {
  await goTo(page, 'Productos');
  await tableRow(page, 'Pendientes').locator('a', { hasText: 'Pendientes' }).click();
  await tableRow(page, 'Gota azul').locator('a', { hasText: 'Gota azul' }).click();
  return page.locator('.modal-dialog', { hasText: 'Gota azul' }).first();
}

test('«Guardar y añadir otro» en materiales no pisa el anterior y guarda el stock mínimo y el precio inicial (L7, L8, U23)', async () => {
  const { app, page } = await launchApp(sandbox);
  try {
    await goTo(page, 'Materiales');
    await clickNew(page);
    await page.locator('app-text-input[label="Nombre"] input').fill('Resina epoxi');
    await numberInput(page, 'Cantidad que tienes').fill('0');
    await numberInput(page, 'Avisar si quedan menos de').fill('500');
    // Aún sin compras: lo que le costó, para que los productos tengan coste.
    await numberInput(page, 'Te costó').fill('49');
    await numberInput(page, 'Por esta cantidad').fill('1640');
    await expect(page.locator('[data-testid="material-ref-price"]')).toHaveText(/Te sale a 29,88\s€\/kg/);
    await save(page, 'Guardar y añadir otro');

    await expect(page.locator('app-text-input[label="Nombre"] input')).toHaveValue('');
    await page.locator('app-text-input[label="Nombre"] input').fill('Mica dorada');
    await numberInput(page, 'Cantidad que tienes').fill('40');
    await save(page);

    await expect(tableRow(page, 'Mica dorada')).toBeVisible();
    const materials = readList(sandbox, 'materials.json');
    expect(materials.map((m) => m.name).sort()).toEqual(['Mica dorada', 'Resina epoxi']);
    expect(new Set(materials.map((m) => m.id)).size).toBe(2);
    expect(materials.find((m) => m.name === 'Resina epoxi')).toMatchObject({ quantity: 0, minThreshold: 500, lowPrice: 0.029878, highPrice: 0.029878 });
    expect(materials.find((m) => m.name === 'Mica dorada')).toMatchObject({ quantity: 40, lowPrice: 0, highPrice: 0 });
  } finally {
    await app.close();
  }
});

test('una compra suma stock y pone precio al material, y al borrarla se descuenta (L1, L5, L9)', async () => {
  seedData(sandbox, { 'materials.json': [material({ id: 'resina', name: 'Resina epoxi', quantity: 200 })] });
  const { app, page } = await launchApp(sandbox);
  try {
    await goTo(page, 'Materiales');
    await tableRow(page, 'Resina epoxi').locator('a', { hasText: 'Resina epoxi' }).click();
    await page.getByRole('button', { name: 'Apuntar una compra de este material' }).click();

    // La compra ya viene con el material elegido.
    await expect(page.locator('app-search-input[label="Material"] input')).toHaveValue('Resina epoxi');
    // En el orden natural: cuánto, cuánto costó, dónde (la web de la tienda ya no es obligatoria).
    await page.locator('app-select-input[label="En"] select').selectOption({ label: 'Kilogramos' });
    await numberInput(page, 'Cantidad').fill('1');
    await numberInput(page, 'Lo que pagaste').fill('25');
    await expect(page.getByTestId('purchase-unit-price')).toHaveText(/Te sale a 25,00\s€\/kg/);
    await page.locator('app-text-input[label="Tienda"] input').fill('Resinas Pepe');
    await save(page);
    await expect(page.locator('ngb-toast', { hasText: 'Compra guardada' })).toBeVisible();

    // De vuelta en la ficha del material: 200 g + 1 kg.
    await expect(numberInput(page, 'Cantidad que tienes')).toHaveValue('1200');
    await expect(page.getByTestId('material-price')).toContainText(/25,00\s€\/kg/);
    expect(readList(sandbox, 'materials.json')[0]).toMatchObject({ quantity: 1200, lowPrice: 0.025, highPrice: 0.025 });
    const [purchase] = readList(sandbox, 'purchases.json');
    expect(purchase).toMatchObject({ updateMaterialsQuantity: true, updateMaterialsPrice: true, scale: 'kg', quantity: 1 });

    // La ficha enseña de dónde sale la cantidad (Fase 2).
    const movements = page.getByTestId('stock-movements').locator('tbody tr');
    await expect(movements).toHaveCount(2);
    await expect(movements.first()).toContainText(`Compra ${purchase.name}`);
    await expect(movements.first()).toContainText(/\+1\.?000 gramos/);
    await expect(movements.last()).toContainText('Lo que había al empezar a apuntar los movimientos');

    await goTo(page, 'Compras');
    await rowAction(page, purchase.name, 'Eliminar');
    await page.locator('.modal-dialog').getByRole('button', { name: 'Sí, eliminar' }).click();
    await expect(page.getByText('Compra eliminada')).toBeVisible();
    expect(readList(sandbox, 'materials.json')[0].quantity).toBe(200);
    expect(readList(sandbox, 'purchases.json')).toEqual([]);
    expect(readStockMovements(sandbox, 'resina').map((m) => [m.reason, m.delta])).toEqual([['compra-borrada', -1000], ['compra', 1000], ['inicial', 200]]);
  } finally {
    await app.close();
  }
});

test('un producto enseña su coste y PVP, y registrar producción baja el stock (L10, L12)', async () => {
  seedData(sandbox, WORKSHOP);
  const { app, page } = await launchApp(sandbox);
  try {
    await goTo(page, 'Productos');
    await tableRow(page, 'Pendientes').locator('a', { hasText: 'Pendientes' }).click();
    await expect(tableRow(page, 'Gota azul')).toContainText(/1,95\s€/);
    await expect(tableRow(page, 'Gota azul')).toContainText(/6,44\s€/);

    const variant = await openVariant(page);
    const summary = variant.getByTestId('variant-summary');
    await expect(summary).toContainText(/Te cuesta hacerla: 1,95\s€/);
    await expect(summary).toContainText(/2,15\s€ con imprevistos/);
    await expect(summary).toContainText(/PVP sugerido: 6,44\s€/);

    // Desde la ficha de la variante: se cierra y se abre «Piezas hechas», sin ventanas encima de otras (U29).
    await variant.getByRole('button', { name: 'Apuntar piezas hechas', exact: true }).click();
    const production = page.locator('.modal-dialog', { hasText: 'Piezas hechas: Pendientes · Gota azul' });
    await expect(production).toBeVisible();
    await expect(page.locator('.modal-dialog')).toHaveCount(1);
    await numberInput(production, 'Cuántas has hecho').fill('3');
    await production.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Piezas apuntadas')).toBeVisible();

    // La lista de variantes se refresca sola (L12).
    await expect(tableRow(page, 'Gota azul').locator('td').nth(3)).toHaveText('3');
    const [resin, rings] = readList(sandbox, 'materials.json');
    expect(resin.quantity).toBe(850);
    expect(rings.quantity).toBe(4);
    expect(readList(sandbox, 'tools.json')[0].uses).toBe(3);
    expect(readStockMovements(sandbox, 'resina')[0]).toMatchObject({ reason: 'produccion', delta: -150, quantity: 850, ref_label: 'Pendientes · Gota azul ×3' });

    // Sin anillas suficientes: avisa antes y, si se acepta, el stock se queda a 0 (no en negativo).
    await rowAction(page, 'Gota azul', 'Apuntar hechas');
    await numberInput(production, 'Cuántas has hecho').fill('5');
    await production.getByRole('button', { name: 'Guardar' }).click();
    const warning = page.locator('.modal-dialog', { hasText: 'Antes de apuntar las piezas' });
    await expect(warning).toContainText('Hacen falta 10 unidades de «Anillas» y solo hay 4 unidades');
    await warning.getByRole('button', { name: 'Apuntarlas igualmente' }).click();
    await expect(tableRow(page, 'Gota azul').locator('td').nth(3)).toHaveText('8');
    expect(readList(sandbox, 'materials.json')[1].quantity).toBe(0);
  } finally {
    await app.close();
  }
});

test('una variante con un material borrado avisa de que su coste sale más barato (L10)', async () => {
  seedData(sandbox, { ...WORKSHOP, 'materials.json': [RESIN] });
  const { app, page } = await launchApp(sandbox);
  try {
    const variant = await openVariant(page);
    await expect(variant.getByText('Este material ya no existe')).toBeVisible();
    await expect(variant.locator('.alert-warning')).toContainText('más barato de lo real');
    await expect(variant.getByTestId('variant-summary')).toContainText(/Te cuesta hacerla: 1,75\s€/);
  } finally {
    await app.close();
  }
});

test('una venta suma unidades vendidas y sale en el resumen; al borrarla se quitan (L3, L5, L6)', async () => {
  seedData(sandbox, WORKSHOP);
  const { app, page } = await launchApp(sandbox);
  try {
    await goTo(page, 'Ventas');
    await clickNew(page);
    // Una venta nueva ya lleva la fecha de hoy.
    await pickFromSearch(page, 'Producto', 'Pend', 'Pendientes');
    await pickFromSearch(page, 'Variante', 'Gota', 'Gota azul');
    await page.locator('app-product-sale-selector app-number-input[label="Piezas"] input').fill('2');
    await page.locator('app-product-sale-selector app-number-input[label="Te pagaron (€)"] input').fill('15');
    await save(page);

    await expect(page.locator('ngb-toast', { hasText: 'Venta guardada' })).toBeVisible();
    await expect(tableRow(page, 'V-00000001')).toBeVisible();
    expect(readList(sandbox, 'products.json')[0].variants[0].unitsSold).toBe(2);

    await page.locator('app-header a').first().click();
    const summary = page.locator('[data-testid="summary"]');
    await expect(summary.locator('[data-testid="sales-income"]')).toHaveText(/15,00\s€/);
    await expect(summary.locator('[data-testid="top-products"]')).toContainText('Pendientes');
    await expect(summary.locator('[data-testid="top-products"]')).toContainText('2 vendidos');
    // La venta es de hoy: cuenta también en «Este mes».
    await expect(summary.locator('[data-testid="money"] tr', { hasText: 'Ventas' })).toContainText(/15,00\s€\s*15,00\s€/);

    await goTo(page, 'Ventas');
    await rowAction(page, 'V-00000001', 'Eliminar');
    await page.locator('.modal-dialog').getByRole('button', { name: 'Sí, eliminar' }).click();
    await expect(page.getByText('Venta eliminada')).toBeVisible();
    expect(readList(sandbox, 'products.json')[0].variants[0].unitsSold).toBe(0);
  } finally {
    await app.close();
  }
});

test('cambiar los ajustes cambia el PVP sugerido de los productos (L19)', async () => {
  seedData(sandbox, WORKSHOP);
  const { app, page } = await launchApp(sandbox);
  try {
    await goTo(page, 'Ajustes');
    // Guardar con un campo vacío dice cuál falta; salir con cambios sin guardar pregunta antes.
    await numberInput(page, 'Multiplicador').fill('');
    await save(page);
    await expect(page.locator('ngb-toast', { hasText: 'Falta algo por rellenar' })).toContainText('Multiplicador del PVP');
    await goTo(page, 'Productos');
    await page.locator('.modal-dialog', { hasText: '¿Salir sin guardar?' }).getByRole('button', { name: 'Seguir aquí' }).click();
    await expect(page.locator('h1')).toHaveText('Ajustes');

    await numberInput(page, 'Imprevistos').fill('20');
    await numberInput(page, 'Multiplicador').fill('2');
    await expect(page.locator('[data-testid="pricing-example"]')).toContainText(/24,00\s€/);
    await save(page);
    await expect(page.getByText('Ajustes guardados')).toBeVisible();
    expect(readList(sandbox, 'settings.json')[0].pricing).toEqual({ contingencyPercent: 20, markup: 2 });

    // 1,95 € × 1,2 × 2 = 4,68 €
    await goTo(page, 'Productos');
    await tableRow(page, 'Pendientes').locator('a', { hasText: 'Pendientes' }).click();
    await expect(tableRow(page, 'Gota azul')).toContainText(/4,68\s€/);
  } finally {
    await app.close();
  }
});

test('los decimales se escriben con coma, como en cualquier sitio (U20)', async () => {
  const { app, page } = await launchApp(sandbox);
  try {
    await goTo(page, 'Ajustes');
    const contingency = numberInput(page, 'Imprevistos');
    await contingency.fill('');
    // Con el teclado, como lo haría ella (fill() no pasa por la configuración regional).
    await contingency.pressSequentially('12,5');
    await save(page);
    await expect(page.getByText('Ajustes guardados')).toBeVisible();
    expect(readList(sandbox, 'settings.json')[0].pricing.contingencyPercent).toBe(12.5);
    await expect(contingency).toHaveValue('12.5');
  } finally {
    await app.close();
  }
});

test('entregar un encargo lo cobra, cuenta sus piezas como vendidas y descuenta sus materiales (L11)', async () => {
  const order = {
    id: 'o1', name: 'E-00000001', number: 1, client: 'c1', description: 'Para su madre',
    products: [{ productId: 'pendientes', productVariantId: 'gota-azul', quantity: 2 }],
    price: 20, costPrice: 3.9, estimatedCostPrice: 4.3, paid: false, paidment: 0, estimatedProfit: 15.7, profit: 0,
    estimatedDeliveryDate: '2026-12-20T00:00:00.000Z',
  };
  seedData(sandbox, { ...WORKSHOP, 'clients.json': [{ id: 'c1', name: 'Lucía', alias: '' }], 'orders.json': [order] });
  const { app, page } = await launchApp(sandbox);
  try {
    await goTo(page, 'Encargos');
    await rowAction(page, 'E-00000001', 'Ver');
    await page.getByRole('button', { name: 'Encargo entregado' }).click();

    const dialog = page.locator('.modal-dialog', { hasText: 'Entregar encargo' });
    await expect(numberInput(dialog, 'Lo que te han pagado')).toHaveValue('20');
    await expect(dialog.locator('app-check-input input[type="checkbox"]')).toBeChecked();
    await dialog.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.locator('ngb-toast', { hasText: 'está entregado y cobrado' })).toBeVisible();

    expect(readList(sandbox, 'orders.json')[0]).toMatchObject({ paid: true, paidment: 20, profit: 15.7, productionRegistered: true });
    expect(readList(sandbox, 'products.json')[0].variants[0]).toMatchObject({ unitsSold: 2, unitsProduced: 2 });
    const [resin, rings] = readList(sandbox, 'materials.json');
    expect([resin.quantity, rings.quantity]).toEqual([900, 6]);
    expect(readList(sandbox, 'tools.json')[0].uses).toBe(2);

    // Al modificar el pago ya no se ofrece descontar otra vez.
    await page.getByRole('button', { name: 'Cambiar lo cobrado' }).click();
    await expect(dialog).toContainText('ya se restaron de lo que tienes');
    await expect(dialog.locator('app-check-input')).toHaveCount(0);
  } finally {
    await app.close();
  }
});
