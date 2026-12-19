import { expect, Page, test } from '@playwright/test';
import { DEMO } from '../fixtures/demo-data';
import { clickNew, createSandbox, expectNoAppErrors, goTo, launchApp, numberInput, pickFromSearch, readList, removeSandbox, rowAction, Sandbox, seedDemoData } from './app';

// Fase 3: cómo se comportan las fichas (consultar, editar, guardar y salir).

let sandbox: Sandbox;

test.beforeEach(() => {
  sandbox = createSandbox();
});

test.afterEach(() => {
  removeSandbox(sandbox);
  expectNoAppErrors();
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const textInput = (page: Page, label: string) => page.locator(`app-text-input[label="${label}"] input`);
const toast = (page: Page, text: string) => page.locator('ngb-toast', { hasText: text });

test('una ficha dice qué falta, avisa al guardar y no deja perder cambios sin querer (U18, U26)', async () => {
  const { app, page } = await launchApp(sandbox);
  try {
    await goTo(page, 'Herramientas');
    await clickNew(page);

    // Guardar sin rellenar: dice qué falta, lleva al primer campo y no guarda nada.
    await button(page, 'Guardar').click();
    await expect(toast(page, 'Falta algo por rellenar')).toContainText('Nombre');
    await expect(toast(page, 'Falta algo por rellenar')).toContainText('Te costó');
    await expect(page.locator('app-text-input[label="Nombre"] .field-error')).toHaveText('Ponle un nombre');
    await expect(textInput(page, 'Nombre')).toBeFocused();
    expect(readList(sandbox, 'tools')).toEqual([]);

    await textInput(page, 'Nombre').fill('Molde de corazón');
    await numberInput(page, 'Te costó').fill('8');
    await numberInput(page, 'Usos para amortizarla').fill('40');
    await expect(numberInput(page, 'Coste por uso')).toHaveValue('0.2');
    // Pulsar el texto de una casilla también la marca (U28).
    const electric = page.locator('app-check-input', { hasText: 'Es eléctrica' }).locator('input');
    await page.getByText('Es eléctrica', { exact: true }).click();
    await expect(electric).toBeChecked();
    await page.getByText('Es eléctrica', { exact: true }).click();
    await expect(electric).not.toBeChecked();
    await button(page, 'Guardar').click();
    await expect(toast(page, 'Herramienta guardada')).toBeVisible();
    await expect(page.locator('app-list')).toContainText('Molde de corazón');
    expect(readList(sandbox, 'tools')).toMatchObject([{ name: 'Molde de corazón', price: 8, amortizationUses: 40, usePrice: 0.2 }]);

    // Consultar: se lee como una ficha y se sale con «Volver».
    await rowAction(page, 'Molde de corazón', 'Ver');
    await expect(page.locator('form.ficha')).toBeVisible();
    await expect(button(page, 'Volver')).toBeVisible();
    await expect(button(page, 'Cancelar')).toHaveCount(0);

    // Editar y salir con el menú sin guardar: pregunta, y «Seguir aquí» no pierde nada.
    await button(page, 'Editar').click();
    await expect(page.locator('form.ficha')).toHaveCount(0);
    await textInput(page, 'Nombre').fill('Molde de estrella');
    await goTo(page, 'Materiales');
    const dialog = page.locator('.modal-dialog', { hasText: '¿Salir sin guardar?' });
    await button(page, 'Seguir aquí').click();
    await expect(dialog).toHaveCount(0);
    await expect(textInput(page, 'Nombre')).toHaveValue('Molde de estrella');

    // «Cancelar» también pregunta; si sale, no se guarda nada.
    await button(page, 'Cancelar').click();
    await dialog.getByRole('button', { name: 'Salir sin guardar' }).click();
    await expect(page.locator('app-list')).toBeVisible();
    expect(readList(sandbox, 'tools')[0].name).toBe('Molde de corazón');

    // Sin cambios, se sale sin preguntar.
    await rowAction(page, 'Molde de corazón', 'Editar');
    await goTo(page, 'Materiales');
    await expect(page.locator('app-page h1')).toHaveText('Materiales');
  } finally {
    await app.close();
  }
});

test('un encargo se crea desde su cliente y lleva el precio que se acuerda, no solo el sugerido (U22, U25)', async () => {
  seedDemoData(sandbox);
  const { app, page } = await launchApp(sandbox);
  try {
    await goTo(page, 'Clientes');
    // Se encuentra por su teléfono, aunque se escriba sin espacios.
    await expect(page.locator('app-datatable tr', { hasText: 'Carmen López' })).toContainText('600 123 456');
    await page.getByLabel('Buscar').fill('600123');
    await expect(page.locator('app-datatable tbody tr')).toHaveCount(1);
    await rowAction(page, 'Carmen López', 'Ver');
    await button(page, 'Nuevo encargo').click();
    await expect(page.locator('app-search-input[label="Cliente"] input').first()).toHaveValue('Carmen López');

    // Sin fecha, dice qué falta.
    await button(page, 'Guardar').click();
    await expect(toast(page, 'Falta algo por rellenar')).toContainText('Para cuándo');

    await page.locator('app-date-input[label="Para cuándo"] input').fill('2026-12-30');
    await page.locator('app-textarea-input[label="Qué te ha pedido"] textarea').fill('Cuatro posavasos dorados');
    await pickFromSearch(page, 'Producto', 'Posavasos');
    await pickFromSearch(page, 'Variante', 'Dorado');
    await numberInput(page, 'Cuántas').fill('4');

    // Propone el PVP sugerido...
    const price = numberInput(page, 'Precio acordado');
    const numbers = page.locator('[data-testid="order-numbers"]');
    await expect(numbers).toContainText('PVP sugerido');
    await expect(price).not.toHaveValue('');
    // ...pero el precio lo pone ella, y la ganancia sale de ese precio.
    await price.fill('40');
    await expect(numbers).toContainText(/Ganarás unos: \d+,\d\d\s€/);
    await numberInput(page, 'Cuántas').fill('5');
    await expect(price).toHaveValue('40');

    await button(page, 'Guardar').click();
    await expect(toast(page, 'Encargo guardado')).toBeVisible();
    const order = readList(sandbox, 'orders').find((o) => o.description === 'Cuatro posavasos dorados');
    expect(order).toMatchObject({ client: DEMO.client.carmen, price: 40, paid: false, products: [{ quantity: 5 }] });
    expect(order.estimatedProfit).toBeCloseTo(40 - order.estimatedCostPrice, 2);
  } finally {
    await app.close();
  }
});

test('la ficha de un cliente va por apartados, pone sola la provincia y guarda los datos limpios', async () => {
  const { app, page } = await launchApp(sandbox);
  const select = (label: string) => page.locator(`app-select-input[label="${label}"] select`);
  try {
    await goTo(page, 'Clientes');
    await clickNew(page);
    await textInput(page, 'Nombre').fill('Lucía Martín');
    await textInput(page, 'Cómo la conoces').fill('Tienda de regalos');
    await select('Particular o tienda').selectOption({ label: 'Tienda o empresa' });
    await textInput(page, 'NIF o CIF').fill(' b-41.000 000');
    await textInput(page, 'Teléfono').fill('955 12 34 56');
    await textInput(page, 'Otro teléfono').fill('600 98 76 54');
    await textInput(page, 'Email').fill('tienda@ejemplo.es');

    // Instagram: si no es un usuario, dice cómo escribirlo.
    await textInput(page, 'Instagram').fill('Tienda de Lucía');
    await button(page, 'Guardar').click();
    await expect(toast(page, 'Falta algo por rellenar')).toContainText('Instagram');
    await expect(page.locator('app-text-input[label="Instagram"] .field-error')).toContainText('Escribe solo su usuario');
    // Vale también el enlace a su perfil.
    await textInput(page, 'Instagram').fill('https://www.instagram.com/regalosdelucia/?igsh=abc');

    // La provincia sale del código postal.
    await textInput(page, 'Calle, número y piso').fill('Calle Mayor 3, bajo');
    await textInput(page, 'Código postal').fill('41701');
    await expect(textInput(page, 'Provincia')).toHaveValue('Sevilla');
    await textInput(page, 'Población').fill('Dos Hermanas');

    // Del cumpleaños hacen falta el día y el mes, y cada mes tiene sus días.
    const day = page.getByLabel('Día del cumpleaños');
    const month = page.getByLabel('Mes del cumpleaños');
    await month.selectOption({ label: 'febrero' });
    await expect(day.locator('option')).toHaveCount(30); // «Día» y del 1 al 29
    await button(page, 'Guardar').click();
    // (El aviso de Instagram puede seguir a la vista.)
    await expect(toast(page, 'Revisa este campo: Cumpleaños')).toBeVisible();
    await expect(page.locator('app-select-input .field-error')).toHaveText('Falta el día');
    await month.selectOption({ label: 'marzo' });
    await day.selectOption('31');
    // Abril no tiene 31: hay que volver a elegir el día.
    await month.selectOption({ label: 'abril' });
    await expect(day).toHaveValue('');
    await day.selectOption('30');

    await select('Cómo te conoció').selectOption({ label: 'En una feria o un mercadillo' });
    await textInput(page, 'Talla de anillo').fill('14');
    await textInput(page, 'Contorno de muñeca').fill('16 cm');
    await button(page, 'Guardar').click();
    await expect(toast(page, 'Cliente guardado')).toBeVisible();

    const [saved] = readList(sandbox, 'clients');
    expect(saved).toMatchObject({
      name: 'Lucía Martín', alias: 'Tienda de regalos', kind: 'shop', taxId: 'B41000000',
      phone: '955 12 34 56', otherPhone: '600 98 76 54', email: 'tienda@ejemplo.es', instagram: 'regalosdelucia',
      address: 'Calle Mayor 3, bajo', postalCode: '41701', city: 'Dos Hermanas', province: 'Sevilla',
      birthday: { day: 30, month: 4 }, source: 'fair', ringSize: '14', wristSize: '16 cm',
    });
    // Lo que no se rellena no se guarda.
    expect(saved).not.toHaveProperty('necklaceLength');
    expect(saved).not.toHaveProperty('notes');

    // En la lista: es una tienda, se ve dónde está y se encuentra por su población.
    const row = page.locator('app-datatable tbody tr', { hasText: 'Lucía Martín' });
    await expect(row).toContainText('Tienda');
    await expect(row).toContainText('Dos Hermanas');
    await page.getByLabel('Buscar').fill('dos hermanas');
    await expect(page.locator('app-datatable tbody tr')).toHaveCount(1);

    // Mirando la ficha: su Instagram se abre con un enlace.
    await rowAction(page, 'Lucía Martín', 'Ver');
    await expect(textInput(page, 'Instagram')).toHaveValue('@regalosdelucia');
    await expect(page.getByTestId('instagram-link')).toHaveAttribute('href', 'https://www.instagram.com/regalosdelucia/');
    await expect(page.getByTestId('birthday-text')).toHaveValue('30 de abril');
  } finally {
    await app.close();
  }
});

test('mirando la ficha de un cliente salen solo los apartados con algo apuntado y el resumen de sus encargos', async () => {
  seedDemoData(sandbox);
  const { app, page } = await launchApp(sandbox);
  const today = new Date().toLocaleDateString('es-ES');
  try {
    // De Ana solo se sabe el nombre.
    await goTo(page, 'Clientes');
    await rowAction(page, 'Ana García', 'Ver');
    for (const section of ['client-contact', 'client-address', 'client-remember', 'client-sizes']) {
      await expect(page.getByTestId(section), section).toHaveCount(0);
    }
    await expect(page.getByTestId('client-only-name')).toContainText('solo tienes apuntado su nombre');
    const stats = page.getByTestId('client-stats');
    await expect(stats).toContainText(/Encargos\s*1/);
    await expect(stats).toContainText(/Sin entregar\s*1/);
    await expect(stats).toContainText(/Te ha pagado\s*0,00\s€/);
    // Al editar salen todos los apartados, para rellenarlos.
    await button(page, 'Editar').click();
    await expect(page.getByTestId('client-sizes')).toBeVisible();
    await expect(page.getByTestId('client-only-name')).toHaveCount(0);
    await button(page, 'Cancelar').click();

    // Lucía tiene casi todo, pero no sus medidas.
    await rowAction(page, 'Lucía Martín', 'Ver');
    await expect(page.getByTestId('client-contact')).toBeVisible();
    await expect(page.getByTestId('client-address')).toBeVisible();
    await expect(page.getByTestId('client-remember')).toBeVisible();
    await expect(page.getByTestId('client-sizes')).toHaveCount(0);
    await expect(stats).toContainText(/Encargos\s*2/);
    await expect(stats).toContainText(/Sin entregar\s*1/);
    await expect(stats).toContainText(/Te ha pagado\s*60,00\s€/);
    await expect(stats).toContainText(`E-00000003, para el ${today}`);
  } finally {
    await app.close();
  }
});

test('una compra se apunta en orden natural, también un pack de varios materiales (U19, U24)', async () => {
  seedDemoData(sandbox);
  const { app, page } = await launchApp(sandbox);
  try {
    await goTo(page, 'Compras');
    await clickNew(page);
    // Pack de 3 pigmentos de 10 g cada uno: sin elegir «Precio por» ni escalas raras.
    const rows = page.locator('app-purchase-material-selector');
    await pickFromSearch(rows.nth(0), 'Material', 'azul', 'Pigmento azul océano');
    await button(page, 'Añadir otro material del pack').click();
    await pickFromSearch(rows.nth(1), 'Material', 'dorado', 'Pigmento dorado');
    await button(page, 'Añadir otro material del pack').click();
    await pickFromSearch(rows.nth(2), 'Material', 'perla', 'Pigmento blanco perla');
    await expect(page.locator('app-select-input[label="En"] option')).toHaveText(['Gramos', 'Kilogramos']);
    await numberInput(page, 'Cantidad de cada uno').fill('10');
    await numberInput(page, 'Lo que pagaste').fill('9');
    await expect(page.getByTestId('purchase-unit-price')).toHaveText(/Te sale a 0,30\s€\/g/);
    await button(page, 'Guardar').click();
    await expect(toast(page, 'Compra guardada')).toBeVisible();

    const purchase = readList(sandbox, 'purchases').sort((a, b) => b.number - a.number)[0];
    expect(purchase).toMatchObject({ priceCalculation: 'g/u', units: 3, quantity: 10, scale: 'g', updateMaterialsQuantity: true, updateMaterialsPrice: true });
    const materials = readList(sandbox, 'materials');
    const quantity = (id: string) => materials.find((m) => m.id === id)?.quantity;
    expect([quantity(DEMO.material.pigmentoAzul), quantity(DEMO.material.pigmentoDorado), quantity(DEMO.material.pigmentoPerla)]).toEqual([14, 18.5, 19]);

    // Consultarla: se lee como una ficha, con los tres materiales.
    await rowAction(page, purchase.name, 'Ver');
    await expect(page.locator('form.ficha')).toBeVisible();
    await expect(rows).toHaveCount(3);
    await expect(numberInput(page, 'Cantidad de cada uno')).toHaveValue('10');

    // Una compra en kilos se ve en kilos (los desplegables enseñaban siempre la primera opción).
    await button(page, 'Volver').click();
    await rowAction(page, 'C-00000001', 'Ver');
    await expect(page.locator('app-select-input[label="En"] select')).toHaveValue('kg');
    await expect(page.locator('app-select-input[label="En"] select option:checked')).toHaveText('Kilogramos');
  } finally {
    await app.close();
  }
});

test('una variante se mira como ficha y desde ella se apunta una venta, sin ventanas encima de otras (U27, U29)', async () => {
  seedDemoData(sandbox);
  const { app, page } = await launchApp(sandbox);
  try {
    await goTo(page, 'Productos');
    await rowAction(page, 'Pendientes de gota', 'Ver');
    // Mirando el producto, las variantes no se cambian ni se borran sin pulsar «Editar».
    const row = page.locator('app-datatable tr', { hasText: 'Azul océano' });
    await expect(row.getByRole('button', { name: 'Eliminar' })).toHaveCount(0);

    await rowAction(page, 'Azul océano', 'Ver');
    const variant = page.locator('.modal-dialog', { hasText: 'Azul océano' });
    await expect(variant.locator('form.ficha')).toBeVisible();
    await expect(variant.getByTestId('variant-summary')).toContainText('Vendidas: 4');

    // Editar y salir sin guardar: pregunta, también con la × de arriba.
    await variant.getByRole('button', { name: 'Editar', exact: true }).click();
    await variant.locator('app-text-input[label="Nombre"] input').fill('Azul mar');
    await variant.getByTitle('Cerrar').click();
    const dialog = page.locator('.modal-dialog', { hasText: '¿Salir sin guardar?' });
    await dialog.getByRole('button', { name: 'Seguir aquí' }).click();
    await expect(variant.locator('app-text-input[label="Nombre"] input')).toHaveValue('Azul mar');
    await variant.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await dialog.getByRole('button', { name: 'Salir sin guardar' }).click();
    await expect(page.locator('.modal-dialog')).toHaveCount(0);
    expect(readList(sandbox, 'products').find((p) => p.id === DEMO.product.pendientes).variants[0].name).toBe('Azul océano');

    // «Apuntar una venta» cierra la variante y abre «Nueva venta» con ella ya elegida y la fecha de hoy.
    await rowAction(page, 'Azul océano', 'Ver');
    await variant.getByRole('button', { name: 'Apuntar una venta' }).click();
    await expect(page.locator('app-page h1')).toHaveText('Nueva venta');
    await expect(page.locator('.modal-dialog')).toHaveCount(0);
    await expect(page.locator('app-search-input[label="Producto"] input')).toHaveValue('Pendientes de gota');
    await expect(page.locator('app-search-input[label="Variante"] input')).toHaveValue('Azul océano');
    await expect(page.locator('app-date-input[label="Fecha de la venta"] input')).not.toHaveValue('');
    await numberInput(page, 'Piezas').fill('1');
    await numberInput(page, 'Te pagaron').fill('15');
    await button(page, 'Guardar').click();
    await expect(toast(page, 'Venta guardada')).toBeVisible();

    // Vuelve al producto, que ya cuenta la venta.
    await expect(page.locator('app-page h1')).toHaveText('Pendientes de gota');
    await expect(page.locator('app-datatable tr', { hasText: 'Azul océano' }).locator('td').nth(4)).toHaveText('5');
  } finally {
    await app.close();
  }
});

test('una variante nueva dice qué falta, propone la escala de cada material y calcula su coste', async () => {
  seedDemoData(sandbox);
  const { app, page } = await launchApp(sandbox);
  try {
    await goTo(page, 'Productos');
    await rowAction(page, 'Pendientes de gota', 'Editar');
    await button(page, 'Nueva variante').click();
    const variant = page.locator('.modal-dialog', { hasText: 'Nueva variante' });

    await variant.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(toast(page, 'Falta algo por rellenar')).toContainText('Nombre');
    await expect(toast(page, 'Falta algo por rellenar')).toContainText('Material');

    await variant.locator('app-text-input[label="Nombre"] input').fill('Con cadena');
    await pickFromSearch(variant, 'Material', 'Resina epoxi', 'Resina epoxi cristal');
    // La escala se pone sola con la de siempre: gramos para la resina, centímetros para la cadena.
    await expect(variant.locator('app-select-input[label="En"] select').first()).toHaveValue('g');
    await numberInput(variant, 'Cuánto lleva').first().fill('10');
    await variant.getByRole('button', { name: 'Añadir otro material' }).click();
    await pickFromSearch(variant.locator('app-material-selector').nth(1), 'Material', 'Cadena', 'Cadena dorada fina');
    await expect(variant.locator('app-select-input[label="En"] select').nth(1)).toHaveValue('cm');
    await numberInput(variant.locator('app-material-selector').nth(1), 'Cuánto lleva').fill('45');
    // 10 g de resina a 29,90 €/kg (0,30 €) y 45 cm de cadena a 1,80 €/m (0,81 €).
    await expect(variant.getByTestId('variant-summary')).toContainText(/Te cuesta hacerla: 1,11\s€/);

    await variant.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(toast(page, 'Variante guardada')).toBeVisible();
    await expect(page.locator('app-datatable tr', { hasText: 'Con cadena' })).toContainText(/1,11\s€/);
    const saved = readList(sandbox, 'products').find((p) => p.id === DEMO.product.pendientes).variants
      .find((v: { name: string }) => v.name === 'Con cadena');
    expect(saved.materials).toMatchObject([
      { materialId: DEMO.material.resina, scale: 'g', quantity: 10, normalizedQuantity: 10 },
      { materialId: DEMO.material.cadena, scale: 'cm', quantity: 45, normalizedQuantity: 0.45 },
    ]);
  } finally {
    await app.close();
  }
});

test('con la app vacía, el inicio enseña los primeros pasos y se van marcando (U12)', async () => {
  const { app, page } = await launchApp(sandbox);
  try {
    const steps = page.getByTestId('first-steps');
    await expect(steps).toBeVisible();
    await expect(steps.locator('li.done')).toHaveCount(0);
    await steps.getByRole('link', { name: 'Nuevo material' }).click();
    await expect(page.locator('app-page h1')).toHaveText('Nuevo material');
    await textInput(page, 'Nombre').fill('Resina epoxi');
    await numberInput(page, 'Cantidad que tienes').fill('500');
    await button(page, 'Guardar').click();
    await expect(toast(page, 'Material guardado')).toBeVisible();

    await page.locator('app-header a.home-link').click();
    await expect(steps.locator('li.done')).toHaveCount(1);
    await expect(steps.locator('li.done')).toContainText('Apunta tus materiales');
    // Sin productos todavía no hay accesos directos: lo primero es terminar los pasos.
    await expect(page.getByRole('navigation', { name: 'Accesos directos' })).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test('el inicio dice qué encargos hay que entregar, con su cliente, y qué materiales comprar (U13)', async () => {
  seedDemoData(sandbox);
  const { app, page } = await launchApp(sandbox);
  try {
    await expect(page.getByTestId('first-steps')).toHaveCount(0);
    const orders = page.getByTestId('orders-to-deliver');
    // Primero el retrasado, luego el de hoy y el de dentro de 3 días.
    await expect(orders.locator('li')).toHaveCount(3);
    await expect(orders.locator('li').nth(0)).toContainText('Ana García');
    await expect(orders.locator('li').nth(0)).toContainText('Colgante de flores con cadena larga');
    await expect(orders.locator('li').nth(0)).toContainText('Retrasado 2 días');
    await expect(orders.locator('li').nth(1)).toContainText('Para hoy');
    await expect(orders.locator('li').nth(2)).toContainText('Carmen López');
    await expect(orders.locator('li').nth(2)).toContainText('En 3 días');
    await expect(page.getByTestId('materials-to-buy')).toContainText('Ganchos de pendiente de plata');
    await expect(page.getByTestId('materials-to-buy')).toContainText('Quedan 12 unidades');
    // Carmen cumple años dentro de 2 días; Lucía, dentro de 40 (no sale).
    const birthdays = page.getByTestId('birthdays');
    await expect(birthdays.locator('li')).toHaveCount(1);
    await expect(birthdays).toContainText('Carmen López');
    await expect(birthdays).toContainText('En 2 días');

    await page.getByRole('link', { name: 'Apuntar una venta' }).click();
    await expect(page.locator('app-page h1')).toHaveText('Nueva venta');
    await page.locator('app-header a.home-link').click();
    await orders.getByRole('link', { name: /Carmen López/ }).click();
    await expect(page.locator('app-page h1')).toHaveText('E-00000004 · Carmen López');
  } finally {
    await app.close();
  }
});

test('cada pantalla lleva a su ayuda, y la ayuda se lee de principio a fin con sus capturas (U3, U30, U31)', async () => {
  seedDemoData(sandbox);
  const { app, page } = await launchApp(sandbox);
  /** Todas las imágenes del tema que se ve han cargado (ninguna rota). */
  const expectImagesLoaded = async () => {
    const images = page.locator('.help-topic img');
    await expect.poll(() => images.evaluateAll((items) => items.every((img) => (img as HTMLImageElement).complete
      && (img as HTMLImageElement).naturalWidth > 0))).toBe(true);
  };
  try {
    // «¿Cómo funciona?» de la ficha de una compra lleva al tema de las compras.
    await goTo(page, 'Compras');
    await rowAction(page, 'C-00000006', 'Ver');
    await page.getByTestId('page-help').click();
    await expect(page.locator('.help-topic h2')).toHaveText('Compras');
    await expect(page.locator('.help-menu [aria-current="page"]')).toHaveText('Compras');
    // Una sola página: un solo título de página (antes cada tema metía otra dentro).
    await expect(page.locator('h1')).toHaveCount(1);

    // Desde el primer tema hasta el último con «Siguiente».
    await page.locator('.help-menu a', { hasText: 'Primeros pasos' }).click();
    const titles: string[] = [];
    for (;;) {
      await expectImagesLoaded();
      titles.push((await page.locator('.help-topic h2').textContent())!.trim());
      const next = page.getByRole('link', { name: /^Siguiente: / });
      if (!await next.count()) {
        break;
      }
      await next.click();
    }
    expect(titles).toEqual([
      'Primeros pasos', 'Materiales', 'Herramientas', 'Compras', 'Productos y variantes', 'Piezas hechas',
      'Cómo se calcula el precio', 'Clientes', 'Encargos', 'Ventas', 'Borrar cosas', 'Copias de seguridad',
    ]);

    // Los «?» de los precios explican cada número con los ajustes que hay.
    await page.locator('.help-topic a', { hasText: 'Copias' }).first().click();
    await goTo(page, 'Productos');
    await rowAction(page, 'Pendientes de gota', 'Ver');
    await rowAction(page, 'Azul océano', 'Ver');
    await page.getByTestId('variant-summary').getByRole('button', { name: /^Ayuda: El coste más un 10 %/ }).hover();
    await expect(page.locator('ngb-tooltip-window')).toContainText('por lo que se pierde o sale mal');
  } finally {
    await app.close();
  }
});
