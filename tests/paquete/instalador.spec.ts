import { expect, test } from '@playwright/test';
import { ChildProcess, execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createSandbox, REPO_ROOT, removeSandbox, Sandbox } from '../e2e/app';

/**
 * El instalador de verdad, como lo usa tu madre (decisión 0013): instala, vuelve a instalar con la app abierta
 * (tiene que cerrarla él solo, sin PowerShell) y desinstala, y lo apunta todo en instalacion.txt.
 *
 * Instala de verdad: escribe en el registro de Windows y pone accesos directos en el Escritorio y en el menú
 * Inicio (los quita al desinstalar). Por eso solo se ejecuta en GitHub Actions o con TALLER_PROBAR_INSTALADOR=1,
 * y nunca en un ordenador que ya tenga la app instalada: el instalador quitaría la que hay.
 * Para probarlo en un ordenador con la app, se hace un instalador con otro nombre y se le pasa en
 * TALLER_INSTALADOR (ver docs/desarrollo.md, «Probar el instalador»).
 */

const PACKAGE = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
const INSTALLER = process.env['TALLER_INSTALADOR'] ?? path.join(REPO_ROOT, 'release', `Instalar-El-Taller-de-Aurora-${PACKAGE.version}.exe`);
const ENABLED = !!process.env['CI'] || process.env['TALLER_PROBAR_INSTALADOR'] === '1';
const UNINSTALL_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall';

/** Cuánto puede tardar el instalador como mucho (copia unos 300 MB). */
const INSTALL_TIMEOUT_MS = 3 * 60_000;

test.describe.configure({ timeout: 10 * 60_000 });

let sandbox: Sandbox;

test.beforeEach(() => {
  sandbox = createSandbox();
});

test.afterEach(() => {
  removeSandbox(sandbox);
});

test('instala, cierra la app si está abierta, desinstala, y lo apunta todo en instalacion.txt', async () => {
  test.skip(!ENABLED, 'Instala la app de verdad: solo en GitHub Actions o con TALLER_PROBAR_INSTALADOR=1.');

  // Lo que hay dentro del instalador: el .exe de la app (con el nombre que se instala), su paquete y su versión.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const asar = require('@electron/asar');
  const unpacked = path.join(path.dirname(INSTALLER), 'win-unpacked');
  const exes = fs.readdirSync(unpacked).filter((file) => file.endsWith('.exe'));
  expect(exes).toHaveLength(1);
  const productName = path.basename(exes[0], '.exe');
  const app = JSON.parse(asar.extractFile(path.join(unpacked, 'resources', 'app.asar'), 'package.json').toString());
  const uninstallerName = `Uninstall ${productName}.exe`;
  if (isInstalled(uninstallerName)) {
    throw new Error(`«${productName}» ya está instalada en este ordenador: el instalador la quitaría. `
      + 'Prueba con un instalador con otro nombre (docs/desarrollo.md, «Probar el instalador»).');
  }

  const installDir = path.join(sandbox.dir, 'Programas', app.name);
  // El instalador lee /D= hasta el final de la línea y sin comillas.
  expect(installDir).not.toContain(' ');
  const exe = path.join(installDir, `${productName}.exe`);
  const desktopLink = path.join(windowsFolder('Desktop'), `${productName}.lnk`);
  const log = path.join(sandbox.root, 'instalacion.txt');
  const appLog = path.join(sandbox.root, 'registro.txt');
  const env = { ...process.env, TALLER_DATA_DIR: sandbox.root, TALLER_SIN_ACTUALIZACIONES: '1', TALLER_NO_MAXIMIZE: '1' };
  const userData = path.join(process.env['APPDATA'] ?? '', productName);
  const userDataExisted = fs.existsSync(userData);
  let running: ChildProcess | undefined;

  try {
    // 1. Instalar (como al actualizarse sola: sin ventana).
    expect(await run(INSTALLER, ['/S', `/D=${installDir}`], env)).toBe(0);
    expect(fs.existsSync(exe)).toBe(true);
    expect(fs.existsSync(desktopLink)).toBe(true);
    expect(isInstalled(uninstallerName)).toBe(true);
    let lines = readLog(log);
    for (const line of lines) {
      expect(line).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} {2}\S/);
    }
    expect(lines[0]).toMatch(new RegExp(`Instalador de El Taller de Aurora ${escape(app.version)}, en Windows \\d+\\.\\d+\\.\\d+: .*/S`));
    // 603 es lo que contesta nsProcess cuando no la encuentra: la comprobación es la nuestra, no la de PowerShell.
    expect(text(lines)).toContain('La app no está abierta (603)');
    expect(text(lines)).toContain(`Copiando la app en ${installDir}`);
    expect(text(lines)).toContain('App copiada');
    expect(text(lines)).toContain(`Instalada la versión ${app.version}`);
    // Sin ventana no se abre la app al acabar (al actualizarse, la abre electron-updater con --force-run).
    expect(text(lines)).not.toContain('Abriendo la app');

    // 2. Abrir la app instalada y volver a instalar encima: la cierra sola, por las buenas.
    running = spawn(exe, [], { env, stdio: 'ignore' });
    const exited = new Promise((resolve) => running!.once('exit', resolve));
    await expect.poll(() => readText(appLog), { timeout: 60_000 }).toContain('Ventana mostrada');
    const before = readLog(log).length;
    expect(await run(INSTALLER, ['/S', `/D=${installDir}`], env)).toBe(0);
    await exited;
    lines = readLog(log).slice(before);
    expect(text(lines)).toContain(`Ya estaba instalada la versión ${app.version} en ${installDir}: se quita antes`);
    expect(text(lines)).toContain('La app está abierta: la cierro');
    expect(text(lines)).toContain('App cerrada');
    expect(text(lines)).not.toContain('a la fuerza');
    // El desinstalador de la versión anterior, que lanza el instalador.
    expect(text(lines)).toContain(`Desinstalador de El Taller de Aurora ${app.version}`);
    expect(text(lines)).toContain(`Quitando la versión anterior de ${installDir} para poner la nueva`);
    expect(text(lines)).toContain(`Instalada la versión ${app.version}`);
    expect(fs.existsSync(exe)).toBe(true);
    // Se cerró como al pulsar la X: la app lo apuntó, y no hubo errores en la ventana.
    expect(readText(appLog)).toContain('Cerrando la app');
    expect(readText(appLog)).not.toContain('Error en la ventana');

    // 3. Desinstalar: quita la app y sus accesos directos, pero nunca los datos.
    const before2 = readLog(log).length;
    await uninstall(installDir, uninstallerName, env);
    lines = readLog(log).slice(before2);
    expect(text(lines)).toContain(`Desinstalando la app de ${installDir} (los datos no se tocan)`);
    expect(fs.existsSync(exe)).toBe(false);
    expect(fs.existsSync(desktopLink)).toBe(false);
    expect(isInstalled(uninstallerName)).toBe(false);
    expect(fs.existsSync(path.join(sandbox.data, 'taller.db'))).toBe(true);
  } finally {
    if (running && running.exitCode === null) {
      try {
        execFileSync('taskkill', ['/pid', String(running.pid), '/T', '/F'], { stdio: 'ignore' });
      } catch {
        // Ya se había cerrado.
      }
    }
    if (isInstalled(uninstallerName) && fs.existsSync(path.join(installDir, uninstallerName))) {
      await uninstall(installDir, uninstallerName, env).catch(() => undefined);
    }
    // El instalador deja una copia de sí mismo para las actualizaciones; y la app, su caché de Chromium.
    fs.rmSync(path.join(process.env['LOCALAPPDATA'] ?? '', `${app.name}-updater`), { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    if (!userDataExisted) {
      fs.rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
  }
});

/** Ejecuta el instalador (o el desinstalador) y espera a que acabe. Devuelve su código de salida. */
function run(file: string, args: string[], env: NodeJS.ProcessEnv): Promise<number | null> {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { env, stdio: 'ignore' });
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`${path.basename(file)} no ha terminado en ${INSTALL_TIMEOUT_MS / 1000} s: se ha quedado colgado.`));
    }, INSTALL_TIMEOUT_MS);
    child.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      resolve(code);
    });
  });
}

/**
 * Desinstala como lo hace el instalador al actualizar: con una copia del desinstalador fuera de la carpeta
 * (si no, se copia él solo a otro sitio y el proceso que se lanza acaba antes de desinstalar).
 */
async function uninstall(installDir: string, uninstallerName: string, env: NodeJS.ProcessEnv) {
  const copy = path.join(sandbox.dir, 'desinstalador.exe');
  fs.copyFileSync(path.join(installDir, uninstallerName), copy);
  expect(await run(copy, ['/S', '/currentuser', `_?=${installDir}`], env)).toBe(0);
  fs.rmSync(copy, { force: true });
}

/** Si Windows tiene la app en «Aplicaciones instaladas» (por su desinstalador, que lleva su nombre). */
function isInstalled(uninstallerName: string): boolean {
  try {
    execFileSync('reg', ['query', UNINSTALL_KEY, '/s', '/f', uninstallerName, '/d'], { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Una carpeta de Windows del usuario (el Escritorio puede estar en OneDrive, con «ñ» o tildes en el nombre:
 * PowerShell tiene que contestar en UTF-8, no en la página de códigos de la consola).
 */
function windowsFolder(name: string): string {
  const command = `[Console]::OutputEncoding = [Text.Encoding]::UTF8; [Environment]::GetFolderPath('${name}')`;
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], { encoding: 'utf8' }).trim();
}

/** instalacion.txt está en UTF-16 (es lo que NSIS escribe bien), una línea por paso. */
function readLog(file: string): string[] {
  if (!fs.existsSync(file)) {
    return [];
  }
  return fs.readFileSync(file).toString('utf16le').replace(/^\uFEFF/, '').split('\r\n').filter(Boolean);
}

function readText(file: string): string {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

function text(lines: string[]): string {
  return lines.join('\n');
}

function escape(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
