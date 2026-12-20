import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { answerNextFolderDialog, createSandbox, goTo, launchApp, LEGACY_FIXTURES, readList, readPreviousVersionFile, removeSandbox, rowAction, Sandbox, seedData, seedLegacyData, expectNoAppErrors, seedDemoData, allowAppErrors, clickNew, numberInput, seedOldApp, OLD_APP_FOLDER } from './app';
import { DEMO } from '../fixtures/demo-data';

const MATERIALS = [
  { id: 'm1', code: 'R1', name: 'Resina epoxi', description: '', lowPrice: 0.02, highPrice: 0.025, priceCalculation: 'g', categoryIds: [], quantity: 1500, obsolete: false },
  { id: 'm2', code: 'M1', name: 'Mica dorada', description: '', lowPrice: 0.5, highPrice: 0.6, priceCalculation: 'g', categoryIds: [], quantity: 40, obsolete: false },
];

let sandbox: Sandbox;

test.beforeEach(() => {
  sandbox = createSandbox();
});

test.afterEach(() => {
  removeSandbox(sandbox);
  expectNoAppErrors();
});

test('trae los datos de la versión anterior a la carpeta nueva, sin borrar los antiguos, y hace una copia', async () => {
  seedLegacyData(sandbox);
  const { app, page } = await launchApp(sandbox);
  try {
    await expect(page.getByText('¡Tus datos ahora están en un sitio fijo!')).toBeVisible();
    await page.getByRole('button', { name: 'Entendido' }).click();

    expect(readList(sandbox, 'materials')).toHaveLength(4);
    expect(fs.readdirSync(path.join(sandbox.data, 'imagenes'))).toHaveLength(5);
    const legacy = path.join(sandbox.cwd, 'data');
    expect(fs.existsSync(path.join(legacy, 'materials.json'))).toBe(true);
    expect(fs.readdirSync(legacy).some((f) => f.startsWith('LEEME'))).toBe(true);
    expect(fs.readdirSync(sandbox.backups).filter((d) => d.endsWith('_auto'))).toHaveLength(1);

    await goTo(page, 'Materiales');
    await expect(page.locator('app-datatable tbody tr', { hasText: 'yresdfsdf' })).toBeVisible();
  } finally {
    await app.close();
  }
});

test('pasa a la base de datos los ficheros de la versión anterior, sin avisar, y los guarda en version-anterior', async () => {
  seedData(sandbox, { 'materials.json': MATERIALS, 'settings.json': [{ id: 'ajustes', pricing: { contingencyPercent: 20, markup: 2 } }] });
  const { app, page } = await launchApp(sandbox);
  try {
    await goTo(page, 'Materiales');
    await expect(page.locator('app-datatable tbody tr', { hasText: 'Mica dorada' })).toBeVisible();
    await expect(page.locator('.modal-dialog')).toHaveCount(0);

    expect(readList(sandbox, 'materials')).toEqual(MATERIALS);
    expect(readList(sandbox, 'settings')[0].pricing).toEqual({ contingencyPercent: 20, markup: 2 });
    expect(fs.existsSync(path.join(sandbox.data, 'materials.json'))).toBe(false);
    expect(readPreviousVersionFile(sandbox, 'materials.json')).toContain('Mica dorada');
    expect(fs.existsSync(path.join(sandbox.data, 'version-anterior', 'LEEME.txt'))).toBe(true);
    const [backup] = fs.readdirSync(sandbox.backups).filter((d) => d.endsWith('_auto'));
    expect(fs.readdirSync(path.join(sandbox.backups, backup))).toEqual(['taller.db']);
  } finally {
    await app.close();
  }
});

test('las fotos se guardan por su nombre y se ven aunque los datos vengan de otro ordenador (D7)', async () => {
  seedLegacyData(sandbox);
  const { app, page } = await launchApp(sandbox);
  try {
    await page.getByRole('button', { name: 'Entendido' }).click();
    const material = readList(sandbox, 'materials').find((m) => m.name === 'test');
    expect(material.image).toBe('ac4ac05d-075c-47db-8c51-314d73de260b.jpg');

    await goTo(page, 'Materiales');
    await page.locator('app-datatable tbody tr', { hasText: 'test' }).first().locator('a', { hasText: 'test' }).click();
    const image = page.locator('app-page img.clickable').first();
    await expect(image).toHaveAttribute('src', 'taller-imagen://imagenes/ac4ac05d-075c-47db-8c51-314d73de260b.jpg');
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0);
  } finally {
    await app.close();
  }
});

test('al eliminar se puede cancelar, y entonces no se borra nada', async () => {
  seedData(sandbox, { 'materials.json': MATERIALS });
  const { app, page } = await launchApp(sandbox);
  try {
    await goTo(page, 'Materiales');
    await rowAction(page, 'Mica dorada', 'Eliminar');

    const dialog = page.locator('.modal-dialog');
    await expect(dialog).toContainText('¿Seguro que quieres eliminar «Mica dorada»?');
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();

    await expect(page.locator('app-datatable tbody tr', { hasText: 'Mica dorada' })).toBeVisible();
    expect(readList(sandbox, 'materials')).toHaveLength(2);
  } finally {
    await app.close();
  }
});

test('si un fichero de la versión anterior está dañado, avisa, no deja guardar en esa lista y conserva el fichero', async () => {
  const corrupted = '[{"id": "m1", "name": "Resina epo';
  seedData(sandbox, { 'materials.json': corrupted });
  const { app, page } = await launchApp(sandbox);
  allowAppErrors(/DataReadError/); // la lista dañada no se puede leer: es lo que se prueba
  try {
    await expect(page.getByText('No he podido leer tus materiales')).toBeVisible();

    await goTo(page, 'Materiales');
    await clickNew(page);
    await page.locator('app-text-input[label="Nombre"] input').fill('Pigmento azul');
    await numberInput(page, 'Cantidad que tienes').fill('10');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();

    await expect(page.getByText('No se ha guardado ningún cambio en materiales')).toBeVisible();
    expect(readPreviousVersionFile(sandbox, 'materials.json')).toBe(corrupted);
    expect(() => readList(sandbox, 'materials')).not.toThrow();
    expect(readList(sandbox, 'materials')).toEqual([]);
  } finally {
    await app.close();
  }
});

test('restaurar una copia devuelve los datos a como estaban', async () => {
  seedData(sandbox, { 'materials.json': MATERIALS });
  const { app, page } = await launchApp(sandbox);
  try {
    await goTo(page, 'Materiales');
    await rowAction(page, 'Mica dorada', 'Eliminar');
    await page.locator('.modal-dialog').getByRole('button', { name: 'Sí, eliminar' }).click();
    await expect.poll(() => readList(sandbox, 'materials').length).toBe(1);

    await goTo(page, 'Copias');
    await expect(page.getByTestId('data-path')).toHaveText(sandbox.root);
    const rows = page.getByTestId('backups-table').locator('tbody tr');
    await expect(rows).toHaveCount(1);
    await rows.first().getByRole('button', { name: 'Restaurar' }).click();
    await page.locator('.modal-dialog').getByRole('button', { name: 'Sí, restaurar esta copia' }).click();

    // La app se vuelve a cargar con los datos restaurados.
    await page.waitForURL(/index\.html#\/backups$/);
    expect(readList(sandbox, 'materials')).toHaveLength(2);
    await page.locator('app-header').waitFor();
    await goTo(page, 'Materiales');
    await expect(page.locator('app-datatable tbody tr', { hasText: 'Mica dorada' })).toBeVisible();
    // Se guardó una copia del estado anterior a la restauración.
    expect(fs.readdirSync(sandbox.backups).filter((d) => d.endsWith('_antes-de-restaurar'))).toHaveLength(1);
  } finally {
    await app.close();
  }
});

test('se pueden traer a mano los datos de la versión antigua eligiendo la carpeta del programa', async () => {
  seedData(sandbox, { 'materials.json': MATERIALS });
  // La versión antigua estaba en otra carpeta: «<programa antiguo>/data».
  const oldApp = path.join(sandbox.dir, 'Escritorio', 'El Taller de Aurora - Gestion-win32-x64');
  fs.cpSync(LEGACY_FIXTURES, path.join(oldApp, 'data'), { recursive: true });
  const { app, page } = await launchApp(sandbox);
  try {
    await goTo(page, 'Copias');
    await answerNextFolderDialog(app, oldApp);
    await page.getByRole('button', { name: 'Traer los datos de la versión antigua...' }).click();
    await page.locator('.modal-dialog').getByRole('button', { name: 'Sí, elegir la carpeta' }).click();

    await expect.poll(() => readList(sandbox, 'materials').length).toBe(4);
    await page.waitForURL(/index\.html#\/backups$/);
    await page.locator('app-header').waitFor();
    await goTo(page, 'Materiales');
    await expect(page.locator('app-datatable tbody tr', { hasText: 'yresdfsdf' })).toBeVisible();
    // Lo que había antes se guardó en una copia.
    expect(fs.readdirSync(sandbox.backups).filter((d) => d.endsWith('_antes-de-importar'))).toHaveLength(1);
  } finally {
    await app.close();
  }
});

test('encuentra la versión antigua por su acceso directo, trae sus datos y después la quita y avisa', async () => {
  const { appDir, desktop, shortcut } = seedOldApp(sandbox);
  const { app, page } = await launchApp(sandbox, { env: { TALLER_VERSION_ANTIGUA_EN: desktop } });
  try {
    // No estaba en ninguno de los sitios donde se buscan los datos: se encuentran por el acceso directo.
    await expect(page.getByText('¡Tus datos ahora están en un sitio fijo!')).toBeVisible();
    await expect(page.locator('.modal-dialog')).toContainText(path.join(appDir, 'data'));
    await page.getByRole('button', { name: 'Entendido' }).click();
    expect(readList(sandbox, 'materials')).toHaveLength(4);

    // Unos segundos después, como ya no hace falta, se quita (en las pruebas, a una papelera de mentira).
    const notice = page.locator('ngb-toast', { hasText: 'He quitado la versión antigua de la app' });
    await expect(notice).toBeVisible({ timeout: 15_000 });
    await expect(notice).toContainText('la he dejado en la Papelera');
    expect(fs.existsSync(appDir)).toBe(false);
    expect(fs.existsSync(shortcut)).toBe(false);
    const trash = path.join(sandbox.root, 'papelera-de-prueba');
    expect(fs.readdirSync(trash).sort()).toEqual([`1-${OLD_APP_FOLDER}`, '2-El Taller de Aurora.lnk']);
    // Antes, una copia de sus datos.
    const copy = path.join(sandbox.data, 'app-antigua', OLD_APP_FOLDER);
    expect(fs.existsSync(path.join(copy, 'data', 'materials.json'))).toBe(true);
    expect(fs.readFileSync(path.join(copy, 'LEEME.txt'), 'utf8')).toContain(appDir);

    await goTo(page, 'Copias');
    const section = page.getByTestId('old-version');
    await expect(section).toContainText('la he llevado a la Papelera');
    await expect(section).toContainText(path.join(sandbox.data, 'app-antigua'));
    await expect(section).not.toContainText('no se ha borrado');
  } finally {
    await app.close();
  }
});

test('dice qué versión tiene y avisa cuando hay una nueva descargada', async () => {
  const version = JSON.parse(fs.readFileSync(path.join(__dirname, '../../package.json'), 'utf8')).version;
  const { app, page } = await launchApp(sandbox);
  try {
    await goTo(page, 'Copias');
    await expect(page.getByTestId('app-version')).toHaveText(`Tienes la versión ${version}.`);
    // En las pruebas no se buscan actualizaciones: se hace llegar a mano el aviso que manda
    // el proceso principal cuando electron-updater termina de descargar una versión.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('update-ready', '9.9.9'));
    const notice = page.locator('ngb-toast', { hasText: 'Hay una versión nueva de la app' });
    await expect(notice).toContainText('la 9.9.9');
    await expect(notice).toContainText('Se instalará sola cuando cierres la app');
  } finally {
    await app.close();
  }
});

test('apunta en registro.txt cómo arranca, los errores de la ventana y cuándo se cierra', async () => {
  const log = path.join(sandbox.root, 'registro.txt');
  const readLog = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '');
  const { app, page } = await launchApp(sandbox);
  try {
    await expect.poll(readLog).toContain('Ventana mostrada');
    expect(readLog()).toMatch(/Arrancando El Taller de Aurora \S+ \(Electron \S+\) en Windows/);
    expect(readLog()).toContain('Datos listos');
    // Lo que falla dentro de la ventana también queda apuntado.
    allowAppErrors(/prueba del registro/);
    await page.evaluate(() => console.error('prueba del registro'));
    await expect.poll(readLog).toContain('Error en la ventana: prueba del registro');
  } finally {
    await app.close();
  }
  expect(readLog()).toContain('Cerrando la app');
});

test('si la ventana se cierra de golpe, se vuelve a cargar sola', async () => {
  const log = path.join(sandbox.root, 'registro.txt');
  const { app, page } = await launchApp(sandbox);
  try {
    await goTo(page, 'Materiales');
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer());

    await expect.poll(() => fs.readFileSync(log, 'utf8')).toContain('Se vuelve a cargar la ventana');
    // La app vuelve a estar ahí, con su menú (se mira desde el proceso principal: la ventana es otra).
    await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents
      .executeJavaScript('!!document.querySelector("app-header")').catch(() => false))).toBe(true);
    expect(fs.readFileSync(log, 'utf8')).toMatch(/La ventana se ha cerrado de golpe: .*"reason":"(crashed|killed)"/);
  } finally {
    await app.close();
  }
});

test('recargar la ventana (Ctrl+R) no la deja en blanco', async () => {
  seedData(sandbox, { 'materials.json': MATERIALS });
  const { app, page } = await launchApp(sandbox);
  try {
    await goTo(page, 'Materiales');
    await page.evaluate(() => { (window as any).antesDeRecargar = true; location.reload(); });
    // La recarga falla un instante (la URL no tiene index.html) y la app se vuelve a cargar sola en la misma pantalla.
    await expect.poll(() => page.evaluate(() => !(window as any).antesDeRecargar && !!document.querySelector('app-datatable')).catch(() => false)).toBe(true);
    expect(page.url()).toMatch(/#\/materials$/);
    await expect(page.locator('app-datatable tbody tr', { hasText: 'Mica dorada' })).toBeVisible();
  } finally {
    await app.close();
  }
});

test('la ventana cabe en un portátil de 1366×768', async () => {
  const { app } = await launchApp(sandbox);
  try {
    const [minWidth, minHeight] = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getMinimumSize());
    expect(minWidth).toBeLessThanOrEqual(1366);
    expect(minHeight).toBeLessThanOrEqual(728); // 768 menos la barra de tareas
  } finally {
    await app.close();
  }
});

test('todas las pantallas y fichas se abren enteras, con sus estilos y sin pedir nada fuera de la app (ventana aislada)', async () => {
  seedDemoData(sandbox);
  const { app, page } = await launchApp(sandbox);
  const problems: string[] = [];
  page.on('requestfailed', (request) => problems.push(`${request.url()}: ${request.failure()?.errorText}`));
  try {
    const menu = page.locator('app-header a.nav-link');
    const count = await menu.count();
    expect(count).toBeGreaterThan(8);
    for (let i = 0; i < count; i++) {
      await menu.nth(i).click();
      await page.locator('app-page, app-home-page').first().waitFor();
    }
    // Cada ficha, en modo consulta y en modo edición, y cada formulario nuevo. Los errores de consola
    // (por ejemplo, de la CSP) se comprueban al terminar, en expectNoAppErrors.
    const fichas = [
      `material/view/${DEMO.material.resina}`, `material/edit/${DEMO.material.ganchos}`, 'material/new',
      `tool/view/${DEMO.tool.pistola}`, 'tool/new',
      'purchase/view/demo-com-2', 'purchase/new',
      `product/view/${DEMO.product.pendientes}`, 'product/new',
      `client/view/${DEMO.client.lucia}`, 'client/new',
      'order/view/demo-enc-1', 'order/edit/demo-enc-4', 'order/new',
      'sale/view/demo-ven-1', 'sale/new',
    ];
    for (const ficha of fichas) {
      await page.evaluate((hash) => { location.hash = hash; }, `#/${ficha}`);
      await page.locator('app-page').first().waitFor();
      await page.waitForTimeout(150);
    }
    // El formulario de un encargo se rellena entero (antes, un error lo dejaba sin cliente ni piezas).
    await page.evaluate(() => { location.hash = '#/order/view/demo-enc-4'; });
    await expect(page.locator('app-search-input[label="Cliente"] input').first()).toHaveValue('Carmen López');
    // Una ventana de consulta se cierra con la × sin dejar errores (antes quedaba una promesa rechazada).
    await page.evaluate(() => { location.hash = '#/purchase/view/demo-com-2'; });
    await page.locator('app-purchase-material-selector app-search-input app-button button').first().click();
    const viewer = page.locator('.modal-dialog');
    await expect(viewer).toBeVisible();
    await viewer.locator('.modal-header .btn-close').click();
    await expect(viewer).toHaveCount(0);
    // La hoja de estilos de la app está aplicada (si la CSP la bloquea, la app sale sin estilos y casi todo sigue «funcionando»).
    const applied = await page.evaluate(() => [...document.styleSheets].some((sheet) =>
      !!sheet.href && /styles[.-][^/]*\.css$/.test(sheet.href) && sheet.media.mediaText !== 'print' && sheet.cssRules.length > 100));
    expect(applied).toBe(true);
    // La ventana no tiene Node: solo el puente de preload.js.
    expect(await page.evaluate(() => typeof (window as any).require)).toBe('undefined');
    expect(await page.evaluate(() => typeof (window as any).taller?.invoke)).toBe('function');
    expect(problems).toEqual([]);
  } finally {
    await app.close();
  }
});
