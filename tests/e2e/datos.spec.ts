import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { answerNextFolderDialog, createSandbox, goTo, launchApp, LEGACY_FIXTURES, readData, removeSandbox, rowAction, Sandbox, seedData, seedLegacyData } from './app';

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
});

test('trae los datos de la versión anterior a la carpeta nueva, sin borrar los antiguos, y hace una copia', async () => {
  seedLegacyData(sandbox);
  const { app, page } = await launchApp(sandbox);
  try {
    await expect(page.getByText('¡Tus datos ahora están en un sitio fijo!')).toBeVisible();
    await page.getByRole('button', { name: 'Entendido' }).click();

    expect(JSON.parse(readData(sandbox, 'materials.json'))).toHaveLength(4);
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
    expect(JSON.parse(readData(sandbox, 'materials.json'))).toHaveLength(2);
  } finally {
    await app.close();
  }
});

test('si un fichero está dañado, avisa y no lo sobrescribe al guardar', async () => {
  const corrupted = '[{"id": "m1", "name": "Resina epo';
  seedData(sandbox, { 'materials.json': corrupted });
  const { app, page } = await launchApp(sandbox);
  try {
    await expect(page.getByText('No he podido leer tus materiales')).toBeVisible();

    await goTo(page, 'Materiales');
    await page.locator('app-button a', { hasText: 'Nuevo' }).click();
    await page.locator('app-text-input[label="Nombre"] input').fill('Pigmento azul');
    await page.locator('app-number-input', { hasText: 'Cantidad' }).locator('input').fill('10');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();

    await expect(page.getByText('No se ha guardado ningún cambio en materiales')).toBeVisible();
    expect(readData(sandbox, 'materials.json')).toBe(corrupted);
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
    await expect.poll(() => JSON.parse(readData(sandbox, 'materials.json')).length).toBe(1);

    await goTo(page, 'Copias');
    await expect(page.getByTestId('data-path')).toHaveText(sandbox.root);
    const rows = page.getByTestId('backups-table').locator('tbody tr');
    await expect(rows).toHaveCount(1);
    await rows.first().getByRole('button', { name: 'Restaurar' }).click();
    await page.locator('.modal-dialog').getByRole('button', { name: 'Sí, restaurar esta copia' }).click();

    // La app se vuelve a cargar con los datos restaurados.
    await page.waitForURL(/index\.html#\/backups$/);
    expect(JSON.parse(readData(sandbox, 'materials.json'))).toHaveLength(2);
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

    await expect.poll(() => JSON.parse(readData(sandbox, 'materials.json')).length).toBe(4);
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
