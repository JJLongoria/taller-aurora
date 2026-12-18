// Hace las capturas de la ayuda (`src/assets/img/help/`) con los datos de demostración, para que no se queden viejas.
// `npm run capturas-ayuda`: compila la app, hace las capturas y vuelve a compilar para que salgan en `dist/`.
// Cada captura tiene su nombre en las páginas de `src/app/pages/help/pages/`; un test unitario comprueba que cuadran.
import { ElectronApplication, expect, Locator, Page, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { DEMO } from '../fixtures/demo-data';
import { createSandbox, launchApp, numberInput, REPO_ROOT, removeSandbox, rowAction, Sandbox, seedDemoData } from '../e2e/app';

const OUT = path.join(REPO_ROOT, 'src/assets/img/help');
/** Tamaño de la ventana: lo bastante estrecho para que las capturas se lean bien en la ayuda. */
const WINDOW = { width: 1100, height: 760 };

let sandbox: Sandbox;
let app: ElectronApplication;
let page: Page;

async function start(withData: boolean) {
  sandbox = createSandbox();
  if (withData) {
    seedDemoData(sandbox);
  }
  ({ app, page } = await launchApp(sandbox));
  await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setSize(size.width, size.height), WINDOW);
}

async function stop() {
  await app?.close();
  removeSandbox(sandbox);
}

async function open(route: string) {
  await page.evaluate((hash) => { location.hash = hash; }, `#/${route}`);
  await page.waitForTimeout(600);
}

/**
 * Guarda la captura de `target` (o de la ventana sin la barra de título).
 * Con `full`, la página se despliega para que salga entera aunque sea más alta que la ventana.
 */
async function shot(name: string, target?: Locator, full = false) {
  if (full) {
    await page.evaluate(() => {
      const main = document.querySelector<HTMLElement>('main');
      if (main) {
        main.style.height = 'auto';
        main.style.position = 'static';
      }
      document.documentElement.style.height = 'auto';
      document.body.style.height = 'auto';
      document.documentElement.style.overflow = 'visible';
      document.body.style.overflow = 'visible';
    });
  }
  // Sin el cursor de escribir, sin el foco a la vista y sin los avisos de «guardado» encima.
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    document.querySelectorAll<HTMLElement>('app-toasts').forEach((element) => { element.style.visibility = 'hidden'; });
  });
  const file = path.join(OUT, `${name}.png`);
  if (target) {
    await target.screenshot({ path: file });
  } else {
    await page.locator('main').screenshot({ path: file });
  }
  await page.evaluate(() => {
    document.querySelectorAll<HTMLElement>('app-toasts').forEach((element) => { element.style.visibility = ''; });
  });
  if (full) {
    await page.evaluate(() => {
      document.querySelector<HTMLElement>('main')?.removeAttribute('style');
      for (const element of [document.documentElement, document.body]) {
        element.removeAttribute('style');
      }
    });
  }
}

const article = () => page.locator('app-page > article');
const dialog = (title: string | RegExp) => page.locator('.modal-dialog', { hasText: title }).locator('.modal-content').first();

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
  fs.mkdirSync(OUT, { recursive: true });
});

test('capturas con la app vacía', async () => {
  await start(false);
  try {
    await expect(page.getByTestId('first-steps')).toBeVisible();
    await shot('inicio-vacio');
  } finally {
    await stop();
  }
});

test('capturas con los datos de demostración', async () => {
  test.setTimeout(180_000);
  await start(true);
  try {
    await open('');
    await expect(page.getByTestId('summary')).toBeVisible();
    await shot('inicio');

    await open('materials');
    await shot('materiales');

    // Piezas hechas: la ventana antes de guardar, y después guardar para que el material tenga movimientos.
    await open(`product/view/${DEMO.product.pendientes}`);
    await shot('producto', article(), true);
    await rowAction(page, 'Azul océano', 'Apuntar hechas');
    const production = dialog('Piezas hechas');
    await numberInput(production, 'Cuántas has hecho').fill('4');
    await shot('piezas-hechas', production);
    await production.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Piezas apuntadas')).toBeVisible();

    await rowAction(page, 'Azul océano', 'Ver');
    const variant = dialog(/Te cuesta hacerla/);
    await expect(variant.getByTestId('variant-summary')).toBeVisible();
    await shot('variante', variant);
    await variant.getByRole('button', { name: 'Cerrar', exact: true }).last().click();

    await open(`material/view/${DEMO.material.resina}`);
    await shot('material', article(), true);

    await open(`tool/view/${DEMO.tool.pistola}`);
    await shot('herramienta', article(), true);

    await open('purchase/view/demo-com-6');
    await shot('compra', article(), true);
    await open('purchase/view/demo-com-2');
    await shot('compra-pack', article(), true);

    await open('settings');
    await shot('ajustes', article(), true);

    await open(`client/view/${DEMO.client.lucia}`);
    await shot('cliente', article(), true);

    await open('orders');
    await shot('encargos');
    await open('order/view/demo-enc-4');
    await shot('encargo', article(), true);
    await open('order/view/demo-enc-3');
    await page.getByRole('button', { name: 'Encargo entregado' }).click();
    const delivered = dialog('Entregar encargo');
    await shot('encargo-entregado', delivered);
    await delivered.getByRole('button', { name: 'Cancelar' }).click();

    await open('sale/view/demo-ven-1');
    await shot('venta', article(), true);

    await open('materials');
    await rowAction(page, 'Resina epoxi cristal', 'Eliminar');
    const confirm = dialog('Eliminar material');
    await shot('borrar-material', confirm);
    await confirm.getByRole('button', { name: 'Cancelar' }).click();

    // La carpeta de datos de la prueba es temporal: en la captura sale la de verdad.
    await open('backups');
    await page.getByTestId('data-path').evaluate((element) => {
      element.textContent = 'C:\\Users\\...\\Documents\\El Taller de Aurora';
    });
    await shot('copias', article(), true);
  } finally {
    await stop();
  }
});
