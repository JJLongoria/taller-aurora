import { _electron as electron, ElectronApplication, expect, Locator, Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DemoData, demoData } from '../fixtures/demo-data';

export const REPO_ROOT = path.resolve(__dirname, '../..');
export const LEGACY_FIXTURES = path.join(REPO_ROOT, 'tests/fixtures/legacy-data');

// El paquete «electron» exporta la ruta del ejecutable.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const electronPath: string = require('electron');

export interface Sandbox {
  /** Carpeta temporal de la prueba. */
  dir: string;
  /** Raíz de datos de la app (TALLER_DATA_DIR). */
  root: string;
  /** Carpeta `datos` dentro de la raíz. */
  data: string;
  /** Carpeta `copias` dentro de la raíz. */
  backups: string;
  /** Carpeta de trabajo desde la que se lanza la app. */
  cwd: string;
}

export function createSandbox(): Sandbox {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'taller-e2e-'));
  const root = path.join(dir, 'El Taller de Aurora');
  const cwd = path.join(dir, 'cwd');
  fs.mkdirSync(cwd);
  return { dir, root, data: path.join(root, 'datos'), backups: path.join(root, 'copias'), cwd };
}

export function removeSandbox(sandbox: Sandbox) {
  // Reintenta: si la prueba mató la app, Windows tarda un poco en soltar sus ficheros.
  fs.rmSync(sandbox.dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}

/** Pone datos antiguos en `<cwd>/data`, como los dejaba la versión anterior de la app. */
export function seedLegacyData(sandbox: Sandbox) {
  fs.cpSync(LEGACY_FIXTURES, path.join(sandbox.cwd, 'data'), { recursive: true });
}

/** Como la hacía electron-packager: la carpeta que se copió a mano al ordenador de tu madre, y su .exe. */
export const OLD_APP_FOLDER = 'El Taller de Aurora - Gestion-win32-x64';
export const OLD_APP_EXE = 'El Taller de Aurora - Gestion.exe';

/**
 * Pone la versión antigua de la app (un .exe de mentira, su package.json «epoxy» y sus datos en `data`)
 * en `<sandbox>/Programas`, con un acceso directo de verdad en `<sandbox>/Escritorio` que arranca en su carpeta.
 * La app solo la busca ahí si se lanza con `env: { TALLER_VERSION_ANTIGUA_EN: desktop }`.
 *
 * `appDir` es la ruta de verdad, la que da el acceso directo y la que enseña la app. En GitHub la carpeta
 * temporal tiene un nombre corto (`C:\Users\RUNNER~1\...`), y Windows devuelve el largo (`runneradmin`).
 */
export function seedOldApp(sandbox: Sandbox): { appDir: string; desktop: string; shortcut: string } {
  fs.mkdirSync(path.join(sandbox.dir, 'Programas', OLD_APP_FOLDER, 'resources', 'app'), { recursive: true });
  const appDir = fs.realpathSync.native(path.join(sandbox.dir, 'Programas', OLD_APP_FOLDER));
  fs.writeFileSync(path.join(appDir, 'resources', 'app', 'package.json'), JSON.stringify({ name: 'epoxy', version: '0.0.1' }));
  fs.writeFileSync(path.join(appDir, OLD_APP_EXE), 'MZ');
  fs.cpSync(LEGACY_FIXTURES, path.join(appDir, 'data'), { recursive: true });
  const desktop = path.join(sandbox.dir, 'Escritorio');
  fs.mkdirSync(desktop, { recursive: true });
  const shortcut = path.join(desktop, 'El Taller de Aurora.lnk');
  // Las rutas van en variables de entorno: así no hay que escaparlas dentro del comando.
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    '$s = (New-Object -ComObject WScript.Shell).CreateShortcut($env:LNK); $s.TargetPath = $env:TARGET; $s.WorkingDirectory = $env:START_IN; $s.Save()'],
  { env: { ...process.env, LNK: shortcut, TARGET: path.join(appDir, OLD_APP_EXE), START_IN: appDir } });
  return { appDir, desktop, shortcut };
}

/**
 * Pone datos en ficheros JSON en la carpeta de datos, como los dejaba la versión anterior (Fases 0 y 1).
 * Al arrancar, la app los pasa a la base de datos y los guarda en `datos/version-anterior`.
 */
export function seedData(sandbox: Sandbox, files: Record<string, unknown | string>) {
  fs.mkdirSync(sandbox.data, { recursive: true });
  for (const [file, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(sandbox.data, file), typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  }
}

/** Pone los datos de demostración (`tests/fixtures/demo-data.ts`), con fechas relativas a `today`. */
export function seedDemoData(sandbox: Sandbox, today = new Date()): DemoData {
  const data = demoData(today);
  seedData(sandbox, Object.fromEntries(Object.entries(data).map(([collection, items]) => [`${collection}.json`, items])));
  return data;
}

/** Lee un fichero JSON de la versión anterior, tal como quedó tras pasarlo a la base de datos. */
export function readPreviousVersionFile(sandbox: Sandbox, file: string): string {
  return fs.readFileSync(path.join(sandbox.data, 'version-anterior', file), 'utf8');
}

/** Errores de la ventana (consola y excepciones) de la última app arrancada. */
const appErrors: string[] = [];
const allowedErrors: RegExp[] = [];

/** Para las pruebas que provocan un error a propósito: no cuenta los que coincidan. */
export function allowAppErrors(...patterns: RegExp[]) {
  allowedErrors.push(...patterns);
}

/**
 * Ninguna pantalla debe dejar errores en la consola: un error a mitad de pintar una pantalla
 * la deja a medias (por ejemplo, un `eval` bloqueado por la CSP vaciaba el formulario de encargos).
 * Se llama en el `afterEach` de cada fichero de pruebas.
 */
export function expectNoAppErrors() {
  const errors = appErrors.filter((error) => !allowedErrors.some((pattern) => pattern.test(error)));
  appErrors.length = 0;
  expect(errors, 'errores en la consola de la app').toEqual([]);
}

/**
 * Arranca la app con la carpeta de datos de la prueba.
 * Por defecto, la del repositorio (`dist/` y `main.js`); con `executable`, una app empaquetada (`tests/paquete/`).
 * `env`: variables de entorno de más.
 */
export async function launchApp(
  sandbox: Sandbox,
  { executable, env = {} }: { executable?: string; env?: Record<string, string> } = {},
): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await electron.launch({
    executablePath: executable ?? electronPath,
    args: executable ? [] : [REPO_ROOT],
    cwd: sandbox.cwd,
    env: {
      ...process.env,
      TALLER_DATA_DIR: sandbox.root,
      TALLER_NO_MAXIMIZE: '1',
      ...env,
    },
  });
  const page = await app.firstWindow();
  appErrors.length = 0;
  allowedErrors.length = 0;
  page.on('console', (message) => {
    if (message.type() === 'error') {
      appErrors.push(message.text());
    }
  });
  page.on('pageerror', (error) => appErrors.push(String(error)));
  await page.waitForLoadState('domcontentloaded');
  await page.locator('app-header').waitFor();
  return { app, page };
}

/** Pulsa «Nuevo...» o «Nueva...» de la lista abierta (si la lista está vacía hay dos: vale cualquiera). */
export async function clickNew(page: Page) {
  await page.getByRole('link', { name: /^Nuev[oa] / }).first().click();
}

/** Navega con el menú principal. */
export async function goTo(page: Page, menuText: string) {
  await page.locator('app-header a.nav-link', { hasText: menuText }).click();
}

/** Abre el menú de acciones de la fila que contiene `rowText` y pulsa `action`. */
export async function rowAction(page: Page, rowText: string, action: string) {
  const row = page.locator('app-datatable tbody tr', { hasText: rowText }).first();
  const menu = row.locator('.dropdown-toggle-link');
  if (await menu.count()) {
    await menu.click();
    await page.locator('.dropdown-menu.show .dropdown-item', { hasText: action }).click();
  } else {
    await row.getByRole('button', { name: action, exact: true }).click();
  }
}

/** Hace que el próximo diálogo «elegir carpeta» del proceso principal devuelva `folder` sin mostrarse. */
export async function answerNextFolderDialog(app: ElectronApplication, folder: string) {
  await app.evaluate(({ dialog }, chosen) => {
    const original = dialog.showOpenDialog;
    (dialog as any).showOpenDialog = async () => {
      (dialog as any).showOpenDialog = original;
      return { canceled: false, filePaths: [chosen] };
    };
  }, folder);
}

/** Elige un registro en un buscador (`app-search-input`): escribe `search` y pulsa la opción `option`. */
export async function pickFromSearch(scope: Page | Locator, label: string, search: string, option = search) {
  const input = scope.locator(`app-search-input[label="${label}"] input`).first();
  await input.click();
  await input.fill(search);
  const page = 'page' in scope ? scope.page() : scope;
  await page.locator('.dropdown-menu.show .dropdown-item', { hasText: option }).first().click();
}

/** Campo numérico por el texto de su etiqueta (vale también para etiquetas calculadas, como «Cantidad (Gramos)»). */
export function numberInput(scope: Page | Locator, labelText: string): Locator {
  // El localizador interior de «has» se busca dentro de cada campo: tiene que salir de la página, no del ámbito.
  const page = 'page' in scope ? scope.page() : scope;
  return scope.locator('app-number-input', { has: page.locator('label', { hasText: labelText }) }).locator('input').first();
}

/** Abre la base de datos de la app solo para leer (se puede mientras la app está abierta). */
function openDatabase(sandbox: Sandbox) {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { DatabaseSync } = require('node:sqlite');
  return new DatabaseSync(path.join(sandbox.data, 'taller.db'), { readOnly: true, timeout: 5000 });
}

/** Lee una lista guardada en la base de datos (vale «materials» o «materials.json»). */
export function readList<T = any>(sandbox: Sandbox, collection: string): T[] {
  const db = openDatabase(sandbox);
  try {
    const table = collection.replace(/\.json$/, '');
    return db.prepare(`SELECT data FROM "${table}" ORDER BY rowid`).all().map((row: any) => JSON.parse(row.data));
  } finally {
    db.close();
  }
}

/** Movimientos del almacén de un material, del más reciente al más antiguo. */
export function readStockMovements(sandbox: Sandbox, materialId: string): { reason: string; delta: number; quantity: number; ref_label: string | null }[] {
  const db = openDatabase(sandbox);
  try {
    return db.prepare('SELECT reason, delta, quantity, ref_label FROM stock_movements WHERE material_id = ? ORDER BY id DESC').all(materialId)
      .map((row: any) => ({ ...row }));
  } finally {
    db.close();
  }
}
