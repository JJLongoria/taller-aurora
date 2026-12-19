import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const legacyApp = require('../../../electron/legacy-app.js');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const storage = require('../../../electron/storage.js');

const FIXTURES = path.resolve(__dirname, '../../fixtures/legacy-data');
const EXE = 'El Taller de Aurora - Gestion.exe';
const FOLDER = 'El Taller de Aurora - Gestion-win32-x64';

let tmp: string;
/** Como en el ordenador de tu madre: el Escritorio, el menú Inicio, Descargas... */
let desktop: string;
let startMenu: string;
let downloads: string;
let newApp: string;
let dataRoot: string;
let copyDir: string;
let trashDir: string;
/** Lo que apunta cada acceso directo de mentira (los .lnk de verdad los lee Electron). */
let shortcuts: Map<string, { target: string; cwd?: string }>;

beforeEach(() => {
  // La ruta de verdad: en GitHub la carpeta temporal tiene un nombre corto (RUNNER~1) y la app trabaja con el largo.
  tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'taller-legacy-app-')));
  desktop = mkdir('Escritorio');
  startMenu = mkdir('Menu Inicio');
  downloads = mkdir('Descargas');
  newApp = mkdir('Programs', 'taller-aurora');
  dataRoot = mkdir('Documentos', 'El Taller de Aurora');
  copyDir = path.join(dataRoot, 'datos', legacyApp.OLD_APP_COPY_FOLDER);
  trashDir = mkdir('Papelera');
  shortcuts = new Map();
});

afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

function mkdir(...parts: string[]): string {
  const dir = path.join(tmp, ...parts);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Una versión antigua como la que hacía electron-packager: el .exe, `resources/app/package.json` y,
 * si tiene datos, su carpeta `data` (con el LEEME si la app nueva ya los ha traído).
 */
function oldApp(dir: string, { name = 'epoxy', exe = true, data = true, brought = true } = {}): string {
  fs.mkdirSync(path.join(dir, 'resources', 'app'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'resources', 'app', 'package.json'), JSON.stringify({ name, version: '0.0.1' }));
  if (exe) fs.writeFileSync(path.join(dir, EXE), 'MZ');
  if (data) {
    fs.cpSync(FIXTURES, path.join(dir, 'data'), { recursive: true });
    if (brought) bringData(path.join(dir, 'data'));
  }
  return dir;
}

/** Lo que hace la app nueva al traer los datos: deja el LEEME (después de que se guardaran por última vez). */
function bringData(dataDir: string) {
  const anHourAgo = new Date(Date.now() - 3600_000);
  for (const file of fs.readdirSync(dataDir)) fs.utimesSync(path.join(dataDir, file), anHourAgo, anHourAgo);
  const readme = path.join(dataDir, storage.LEGACY_README);
  fs.writeFileSync(readme, 'Los datos se han movido');
  const halfAnHourAgo = new Date(Date.now() - 1800_000);
  fs.utimesSync(readme, halfAnHourAgo, halfAnHourAgo);
}

function shortcut(dir: string, name: string, target: string, cwd?: string): string {
  const file = path.join(dir, `${name}.lnk`);
  fs.writeFileSync(file, '');
  shortcuts.set(file, { target, cwd });
  return file;
}

function readShortcut(file: string) {
  const link = shortcuts.get(file);
  if (!link) throw new Error('No es un acceso directo');
  return link;
}

/** La Papelera de mentira: mueve lo que se quita a `trashDir`. */
const trash = vi.fn(async (file: string) => {
  fs.renameSync(file, path.join(trashDir, `${trash.mock.calls.length}-${path.basename(file)}`));
});

function search(options: Record<string, unknown> = {}) {
  return legacyApp.findLegacyApps({
    shortcutDirs: [desktop, startMenu],
    searchDirs: [desktop, downloads],
    protectedDirs: [newApp, dataRoot],
    readShortcut,
    ...options,
  });
}

function remove(options: Record<string, unknown> = {}) {
  return legacyApp.removeLegacyApps({
    shortcutDirs: [desktop, startMenu],
    searchDirs: [desktop, downloads],
    protectedDirs: [newApp, dataRoot],
    copyDir,
    readShortcut,
    trash,
    filesInUse: () => [],
    ...options,
  });
}

// (Con llaves: si beforeEach devuelve una función, Vitest la llama al terminar.)
beforeEach(() => {
  trash.mockClear();
});

describe('reconocer la versión antigua', () => {
  it('es una carpeta con un .exe y el package.json de «epoxy»', () => {
    expect(legacyApp.isLegacyAppDir(oldApp(path.join(tmp, 'a')))).toBe(true);
    expect(legacyApp.isLegacyAppDir(oldApp(path.join(tmp, 'b'), { name: 'taller-aurora' }))).toBe(false);
    expect(legacyApp.isLegacyAppDir(oldApp(path.join(tmp, 'c'), { exe: false }))).toBe(false);
    expect(legacyApp.isLegacyAppDir(mkdir('d'))).toBe(false);
    expect(legacyApp.isLegacyAppDir(path.join(tmp, 'no-existe'))).toBe(false);
  });

  it('la encuentra por su acceso directo, esté donde esté, y mira sus datos donde arrancaba', () => {
    const app = oldApp(path.join(tmp, 'C', 'Taller', FOLDER));
    const link = shortcut(desktop, 'Taller de Aurora', path.join(app, EXE), path.join(tmp, 'C', 'Taller'));
    const menu = shortcut(mkdir('Menu Inicio', 'Taller'), 'Taller', path.join(app, EXE));
    shortcut(desktop, 'Otra cosa', path.join(tmp, 'C', 'otra.exe'));
    shortcut(desktop, 'Una web', 'https://www.example.com');

    const { apps, brokenShortcuts } = search();

    expect(apps).toEqual([{
      dir: app,
      exes: [path.join(app, EXE)],
      shortcuts: [link, menu],
      dataDirs: [path.join(app, 'data'), path.join(tmp, 'C', 'Taller', 'data')],
    }]);
    expect(brokenShortcuts).toEqual([]);
    expect(legacyApp.legacyDataDirs({
      shortcutDirs: [desktop], searchDirs: [], protectedDirs: [newApp, dataRoot], readShortcut,
    })).toEqual([path.join(app, 'data'), path.join(tmp, 'C', 'Taller', 'data')]);
  });

  it('la encuentra sin acceso directo en el Escritorio o en Descargas, hasta dos carpetas por debajo', () => {
    const onDesktop = oldApp(path.join(desktop, FOLDER));
    const inDownloads = oldApp(path.join(downloads, 'programas', 'taller'));
    oldApp(path.join(downloads, 'a', 'b', 'demasiado-hondo'));

    expect(search().apps.map((app: any) => app.dir)).toEqual([onDesktop, inDownloads]);
  });

  it('nunca toca la app nueva ni la carpeta de sus datos', () => {
    oldApp(newApp);
    const containsTheData = oldApp(path.join(tmp, 'Documentos'));
    shortcut(desktop, 'Nueva', path.join(newApp, EXE));
    shortcut(desktop, 'Rara', path.join(containsTheData, EXE));

    expect(search().apps).toEqual([]);
  });

  it('reconoce la misma carpeta aunque llegue por otro camino (un nombre corto o un enlace)', () => {
    // Un enlace es otra forma de llegar a la misma carpeta, como un nombre corto (C:\Users\RUNNER~1).
    const throughLink = (dir: string, name: string) => {
      const link = path.join(tmp, name);
      fs.symlinkSync(dir, link, 'junction');
      return link;
    };
    oldApp(newApp);
    shortcut(desktop, 'Nueva', path.join(newApp, EXE));
    const app = oldApp(path.join(tmp, 'C', FOLDER));
    const direct = shortcut(desktop, 'Taller', path.join(app, EXE));
    const indirect = shortcut(startMenu, 'Taller', path.join(throughLink(path.join(tmp, 'C'), 'enlace-a-C'), FOLDER, EXE));

    const { apps } = search({ protectedDirs: [throughLink(newApp, 'enlace-a-la-nueva'), dataRoot] });

    expect(apps).toEqual([expect.objectContaining({ dir: app, shortcuts: [direct, indirect] })]);
  });

  it('un acceso directo roto al .exe de la versión antigua sobra; otros rotos, o en un pendrive que no está, no', () => {
    const broken = shortcut(desktop, 'Taller', path.join(tmp, 'ya-no-esta', EXE));
    shortcut(desktop, 'Otro', path.join(tmp, 'ya-no-esta', 'otro.exe'));
    const missingDrive = [...'ZYXWVUTSRQPONMLKJIHG'].find((letter) => !fs.existsSync(`${letter}:\\`));
    if (missingDrive) shortcut(desktop, 'Pendrive', `${missingDrive}:\\${FOLDER}\\${EXE}`);

    expect(search()).toEqual({ apps: [], brokenShortcuts: [broken] });
  });
});

describe('quitar la versión antigua', () => {
  it('copia sus datos, la lleva a la Papelera con sus accesos directos y lo cuenta', async () => {
    const app = oldApp(path.join(desktop, FOLDER));
    const link = shortcut(desktop, 'Taller de Aurora', path.join(app, EXE), app);
    const broken = shortcut(startMenu, 'Taller viejo', path.join(tmp, 'ya-no-esta', EXE));
    const before = fs.readFileSync(path.join(app, 'data', 'materials.json'), 'utf8');

    const report = await remove({ now: new Date(2026, 11, 19, 10, 30) });

    expect(report).toEqual({ removed: [app], shortcuts: [link, broken], kept: [] });
    expect(trash.mock.calls.map(([file]) => file)).toEqual([app, link, broken]);
    expect(fs.existsSync(app)).toBe(false);
    const copy = path.join(copyDir, FOLDER);
    expect(fs.readFileSync(path.join(copy, 'data', 'materials.json'), 'utf8')).toBe(before);
    expect(fs.readdirSync(path.join(copy, 'data', 'images'))).toHaveLength(5);
    const readme = fs.readFileSync(path.join(copy, 'LEEME.txt'), 'utf8');
    expect(readme).toContain(app);
    expect(readme).toContain('19/12/2026');
  });

  it('una versión antigua sin datos se quita sin más', async () => {
    const app = oldApp(path.join(downloads, FOLDER), { data: false });

    const report = await remove();

    expect(report.removed).toEqual([app]);
    expect(fs.existsSync(copyDir)).toBe(false);
  });

  it('si sus datos no se han traído a la app nueva, no se toca nada', async () => {
    const app = oldApp(path.join(desktop, FOLDER), { brought: false });
    shortcut(desktop, 'Taller', path.join(app, EXE));

    const report = await remove();

    expect(report.removed).toEqual([]);
    expect(report.kept).toEqual([{ dir: app, reason: expect.stringContaining('no se han traído') }]);
    expect(trash).not.toHaveBeenCalled();
    expect(fs.existsSync(copyDir)).toBe(false);
  });

  it('tampoco si los datos que arrancaba desde otra carpeta no se han traído', async () => {
    const app = oldApp(path.join(tmp, 'C', FOLDER));
    const elsewhere = mkdir('C', 'datos-de-verdad');
    fs.cpSync(FIXTURES, path.join(elsewhere, 'data'), { recursive: true });
    shortcut(desktop, 'Taller', path.join(app, EXE), elsewhere);

    const report = await remove();

    expect(report.kept).toEqual([{ dir: app, reason: expect.stringContaining(path.join(elsewhere, 'data')) }]);
    expect(trash).not.toHaveBeenCalled();
  });

  it('ni si se ha usado después de traer sus datos', async () => {
    const app = oldApp(path.join(desktop, FOLDER));
    fs.writeFileSync(path.join(app, 'data', 'sales.json'), '[]');

    const report = await remove();

    expect(report.kept).toEqual([{ dir: app, reason: expect.stringContaining('sales.json') }]);
    expect(trash).not.toHaveBeenCalled();
  });

  it('ni si está abierta', async () => {
    const app = oldApp(path.join(desktop, FOLDER));

    const report = await remove({ isRunning: (exe: string) => exe === path.join(app, EXE) });

    expect(report.kept).toEqual([{ dir: app, reason: 'está abierta' }]);
    expect(trash).not.toHaveBeenCalled();
  });

  it('ni si la app nueva muestra fotos de su carpeta, o no se sabe', async () => {
    const app = oldApp(path.join(desktop, FOLDER));
    const photo = path.join(app, 'data', 'images', 'otra.jpg').replace(/\\/g, '/');

    const inUse = await remove({ filesInUse: () => ['D:/Workspace/epoxy/data/images/a.jpg', photo] });
    const unknown = await remove({ filesInUse: () => { throw new Error('La lista de productos no se puede leer'); } });

    expect(inUse.kept).toEqual([{ dir: app, reason: expect.stringContaining('fotos de su carpeta') }]);
    expect(unknown.kept).toEqual([{ dir: app, reason: expect.stringContaining('productos no se puede leer') }]);
    expect(trash).not.toHaveBeenCalled();
  });

  it('si no se puede llevar a la Papelera, se queda con sus accesos directos; la próxima vez no copia otra vez', async () => {
    const app = oldApp(path.join(desktop, FOLDER));
    const link = shortcut(desktop, 'Taller', path.join(app, EXE));
    const log = vi.fn();

    const failed = await remove({ trash: async () => { throw new Error('Acceso denegado'); }, log });

    expect(failed).toEqual({ removed: [], shortcuts: [], kept: [{ dir: app, reason: 'no se ha podido quitar: Acceso denegado' }] });
    expect(fs.existsSync(link)).toBe(true);
    expect(log).toHaveBeenCalledWith('No se ha podido quitar la versión antigua de', app, expect.any(Error));

    const report = await remove();

    expect(report.removed).toEqual([app]);
    expect(report.shortcuts).toEqual([link]);
    expect(fs.readdirSync(copyDir)).toEqual([FOLDER]);
  });

  it('si ya hay una copia de otra versión antigua con el mismo nombre, guarda esta al lado', async () => {
    const first = oldApp(path.join(desktop, FOLDER));
    const second = oldApp(path.join(downloads, FOLDER));

    const report = await remove();

    expect(report.removed).toEqual([first, second]);
    expect(fs.readdirSync(copyDir).sort()).toEqual([FOLDER, `${FOLDER} (2)`]);
    expect(fs.readFileSync(path.join(copyDir, `${FOLDER} (2)`, 'LEEME.txt'), 'utf8')).toContain(second);
  });

  it('si no se puede copiar sus datos, no se quita', async () => {
    const app = oldApp(path.join(desktop, FOLDER));
    fs.mkdirSync(path.dirname(copyDir), { recursive: true });
    fs.writeFileSync(copyDir, 'un fichero donde debería ir la carpeta');

    const report = await remove();

    expect(report.removed).toEqual([]);
    expect(report.kept[0].dir).toBe(app);
    expect(trash).not.toHaveBeenCalled();
  });
});
