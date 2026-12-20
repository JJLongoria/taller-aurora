import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import path from 'node:path';
import { createSandbox, expectNoAppErrors, goTo, launchApp, readList, REPO_ROOT, removeSandbox, Sandbox, seedLegacyData } from '../e2e/app';

/**
 * La app tal como la recibe tu madre: lo que hay en `release/win-unpacked` es lo que el instalador copia.
 * Comprueba que no falta nada en el paquete (si faltara un fichero o un módulo, la app no arrancaría)
 * y que trae los datos de la versión antigua, que es lo que no puede fallar.
 * También prueba las actualizaciones de verdad, salvo instalarlas.
 */

const RELEASE = path.join(REPO_ROOT, 'release');
const UNPACKED = path.join(RELEASE, 'win-unpacked');
const EXECUTABLE = path.join(UNPACKED, 'El Taller de Aurora.exe');
const PACKAGE = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));

let sandbox: Sandbox;

test.beforeAll(() => {
  if (!fs.existsSync(EXECUTABLE)) {
    throw new Error(`No está la app empaquetada (${EXECUTABLE}). Ejecuta «npm run test:paquete», que la genera antes.`);
  }
});

test.beforeEach(() => {
  sandbox = createSandbox();
});

test.afterEach(() => {
  removeSandbox(sandbox);
  expectNoAppErrors();
});

test('el paquete lleva solo la app y lo que necesita para actualizarse', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const asar = require('@electron/asar');
  const files: string[] = asar.listPackage(path.join(UNPACKED, 'resources', 'app.asar'), {});
  const parts = files.map((file) => file.split(/[\\/]/).filter(Boolean));
  const top = new Set(parts.map((p) => p[0]));
  expect([...top].sort()).toEqual(['dist', 'electron', 'main.js', 'node_modules', 'package.json', 'preload.js']);
  // De node_modules solo va el actualizador y lo suyo: Angular ya está compilado en dist/.
  const modules = new Set(parts.filter((p) => p[0] === 'node_modules').map((p) => p[1]));
  expect(modules).toContain('electron-updater');
  expect(modules).not.toContain('@angular');
  expect(modules).not.toContain('electron');
  expect(files.some((file) => /[\\/]dist[\\/]index\.html$/.test(file))).toBe(true);

  // Dónde busca la app las versiones nuevas.
  const updateConfig = fs.readFileSync(path.join(UNPACKED, 'resources', 'app-update.yml'), 'utf8');
  expect(updateConfig).toMatch(/provider: github/);
  expect(updateConfig).toMatch(/owner: JJLongoria/);
  expect(updateConfig).toMatch(/repo: taller-aurora/);
});

test('el instalador y latest.yml (lo que lee el actualizador) son de esta versión', () => {
  const installer = `Instalar-El-Taller-de-Aurora-${PACKAGE.version}.exe`;
  expect(fs.existsSync(path.join(REPO_ROOT, 'release', installer))).toBe(true);
  expect(fs.existsSync(path.join(REPO_ROOT, 'release', `${installer}.blockmap`))).toBe(true);
  const latest = fs.readFileSync(path.join(REPO_ROOT, 'release', 'latest.yml'), 'utf8');
  expect(latest).toContain(`version: ${PACKAGE.version}`);
  expect(latest).toContain(`path: ${installer}`);
});

test('la app empaquetada arranca, trae los datos de la versión antigua y dice su versión', async () => {
  seedLegacyData(sandbox);
  const { app, page } = await launchApp(sandbox, { executable: EXECUTABLE });
  try {
    expect(await app.evaluate(({ app }) => app.isPackaged)).toBe(true);
    await expect(page.getByText('¡Tus datos ahora están en un sitio fijo!')).toBeVisible();
    await page.getByRole('button', { name: 'Entendido' }).click();
    expect(readList(sandbox, 'materials')).toHaveLength(4);
    expect(fs.readdirSync(path.join(sandbox.data, 'imagenes'))).toHaveLength(5);

    await goTo(page, 'Materiales');
    await expect(page.locator('app-datatable tbody tr', { hasText: 'yresdfsdf' })).toBeVisible();
    // Con sus estilos, cargados desde dentro del paquete.
    const styled = await page.evaluate(() => [...document.styleSheets].some((sheet) =>
      !!sheet.href && /styles[.-][^/]*\.css$/.test(sheet.href) && sheet.media.mediaText !== 'print' && sheet.cssRules.length > 100));
    expect(styled).toBe(true);
    // La ventana sigue aislada: sin Node, solo el puente de preload.js.
    expect(await page.evaluate(() => typeof (window as any).require)).toBe('undefined');

    await goTo(page, 'Copias');
    await expect(page.getByTestId('app-version')).toHaveText(`Tienes la versión ${PACKAGE.version}.`);
    // En las pruebas (TALLER_DATA_DIR) no se buscan actualizaciones.
    await expect(page.getByTestId('app-update')).toHaveCount(0);
  } finally {
    await app.close();
  }
  // Y lo ha apuntado todo en el registro, desde la primera línea.
  const log = fs.readFileSync(path.join(sandbox.root, 'registro.txt'), 'utf8');
  expect(log).toContain(`Arrancando El Taller de Aurora ${PACKAGE.version}`);
  expect(log).toContain('"empaquetada":true');
  expect(log).toContain('Datos traídos de');
  expect(log).toContain('Ventana mostrada');
  expect(log).toContain('Cerrando la app');
});

test('busca la versión nueva, la descarga, comprueba que no está dañada y avisa (sin instalarla)', async () => {
  const installer = `Instalar-El-Taller-de-Aurora-${PACKAGE.version}.exe`;
  // Un «GitHub» local que anuncia la versión 99.0.0, con el instalador de esta versión (su sha512 es el de latest.yml).
  const latest = fs.readFileSync(path.join(RELEASE, 'latest.yml'), 'utf8').replace(/^version: .*$/m, 'version: 99.0.0');
  const requests: string[] = [];
  const server = http.createServer((request, response) => {
    const name = decodeURIComponent((request.url ?? '/').split('?')[0].replace(/^\/+/, ''));
    requests.push(name);
    if (name === 'latest.yml') {
      response.writeHead(200, { 'content-type': 'text/yaml' }).end(latest);
    } else if (name === installer || name === `${installer}.blockmap`) {
      const file = path.join(RELEASE, name);
      response.writeHead(200, { 'content-length': fs.statSync(file).size });
      fs.createReadStream(file).pipe(response);
    } else {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const feedUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;

  const { app, page } = await launchApp(sandbox, { executable: EXECUTABLE, env: { TALLER_ACTUALIZACIONES_DESDE: feedUrl } });
  try {
    // La primera búsqueda es a los 10 segundos de abrir.
    const notice = page.locator('ngb-toast', { hasText: 'Hay una versión nueva de la app' });
    await expect(notice).toContainText('la 99.0.0', { timeout: 60_000 });
    expect(requests).toContain('latest.yml');
    expect(requests).toContain(installer);

    await goTo(page, 'Copias');
    await expect(page.getByTestId('app-update')).toContainText('Ya está descargada la versión 99.0.0');
  } finally {
    // Sin cerrar la app como se cierra siempre: al cerrarla instalaría la «versión nueva» en este ordenador.
    // Se mata entera (con los procesos de Chromium, que si no se quedan usando la carpeta de la prueba).
    const exited = new Promise((resolve) => app.process().once('exit', resolve));
    execFileSync('taskkill', ['/pid', String(app.process().pid), '/T', '/F']);
    await exited;
    server.close();
    // Windows tarda unos segundos en soltar los ficheros de los procesos muertos.
    await expect.poll(() => {
      try {
        fs.rmSync(sandbox.dir, { recursive: true, force: true });
        return true;
      } catch {
        return false;
      }
    }, { timeout: 30_000 }).toBe(true);
    // Lo descargado se queda en %LOCALAPPDATA%\taller-aurora-updater (el nombre lo dice app-update.yml).
    fs.rmSync(path.join(process.env['LOCALAPPDATA'] ?? '', 'taller-aurora-updater'), { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
