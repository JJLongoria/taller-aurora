// Recorrido para revisar la interfaz: hace una captura de cada pantalla con los datos de demostración.
// Solo se ejecuta con TALLER_CAPTURAS=<carpeta de salida>.
import { test } from '@playwright/test';
import path from 'node:path';
import { HELP_TOPICS } from '../../src/app/pages/help/help-topics';
import { DEMO } from '../fixtures/demo-data';
import { createSandbox, launchApp, removeSandbox, seedDemoData } from '../e2e/app';

const out = process.env.TALLER_CAPTURAS;
test.skip(!out, 'Solo para revisar la interfaz');

/** La página se desplaza dentro de un contenedor: se despliega para que la captura salga entera. */
async function unrollScroll(page: import('@playwright/test').Page) {
  await page.evaluate(() => {
    for (const element of Array.from(document.querySelectorAll<HTMLElement>('*'))) {
      const style = getComputedStyle(element);
      if (/(auto|scroll|hidden)/.test(style.overflowY) && element.scrollHeight > element.clientHeight + 2 && !element.closest('table')) {
        element.style.overflow = 'visible';
        element.style.height = 'auto';
        element.style.maxHeight = 'none';
      }
    }
    document.documentElement.style.height = 'auto';
    document.body.style.height = 'auto';
    // «main» mide lo que la ventana: que crezca con la página y no deje una franja blanca abajo.
    const main = document.querySelector<HTMLElement>('main');
    if (main) {
      main.style.height = 'auto';
      main.style.minHeight = 'calc(100% - 30px)';
    }
    document.body.style.backgroundColor = 'rgb(33, 37, 41)';
  });
}

test('recorrido de capturas', async () => {
  test.setTimeout(300_000);
  const sandbox = createSandbox();
  seedDemoData(sandbox);
  const { app, page } = await launchApp(sandbox);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1366, 768));
  const routes: [string, string][] = [
    ['01-inicio', ''],
    ['02-materiales', 'materials'],
    ['03-material-ver', `material/view/${DEMO.material.ganchos}`],
    ['04-material-editar', `material/edit/${DEMO.material.resina}`],
    ['05-material-nuevo', 'material/new'],
    ['06-herramientas', 'tools'],
    ['07-herramienta-ver', `tool/view/${DEMO.tool.pistola}`],
    ['08-herramienta-nueva', 'tool/new'],
    ['09-compras', 'purchases'],
    ['10-compra-ver', 'purchase/view/demo-com-2'],
    ['11-compra-nueva', 'purchase/new'],
    ['12-productos', 'products'],
    ['13-producto-ver', `product/view/${DEMO.product.pendientes}`],
    ['14-producto-nuevo', 'product/new'],
    ['15-clientes', 'clients'],
    ['16-cliente-ver', `client/view/${DEMO.client.lucia}`],
    ['16-cliente-nuevo', 'client/new'],
    ['17-encargos', 'orders'],
    ['18-encargo-ver', 'order/view/demo-enc-4'],
    ['19-encargo-nuevo', 'order/new'],
    ['20-ventas', 'sales'],
    ['21-venta-ver', 'sale/view/demo-ven-1'],
    ['22-venta-nueva', 'sale/new'],
    ['23-copias', 'backups'],
    ['24-ajustes', 'settings'],
    ...HELP_TOPICS.map((topic, index): [string, string] => [`${25 + index}-ayuda-${topic.route}`, `help/${topic.route}`]),
  ];
  for (const [name, route] of routes) {
    await page.evaluate((hash) => { location.hash = hash; }, `#/${route}`);
    await page.waitForTimeout(700);
    await unrollScroll(page);
    await page.screenshot({ path: path.join(out!, `${name}.png`), fullPage: true });
  }
  // Ventanas: variante de un producto y su ficha.
  await page.evaluate(() => { location.hash = '#/product/view/demo-pro-pendientes'; });
  await page.waitForTimeout(700);
  const variantRow = page.locator('tr', { hasText: 'Azul océano' }).first();
  if (await variantRow.count()) {
    await variantRow.locator('button').first().click().catch(() => undefined);
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(out!, '99-variante-menu.png') });
  }
  await app.close();
  removeSandbox(sandbox);
});
