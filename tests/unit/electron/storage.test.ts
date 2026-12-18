import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const storage = require('../../../electron/storage.js');

const FIXTURES = path.resolve(__dirname, '../../fixtures/legacy-data');

let tmp: string;
let paths: ReturnType<typeof storage.getPaths>;

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'taller-storage-'));
  paths = storage.getPaths(path.join(tmp, 'root'));
  storage.ensureDirs(paths);
});

afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

function writeRaw(file: string, content: string) {
  fs.writeFileSync(path.join(paths.data, file), content, 'utf8');
}

describe('resolveRoot', () => {
  it('usa TALLER_DATA_DIR cuando está definida', () => {
    const root = storage.resolveRoot({ env: { TALLER_DATA_DIR: tmp }, isPackaged: true, documentsDir: 'C:/Docs', appDir: 'C:/App' });
    expect(root).toBe(path.resolve(tmp));
  });

  it('con la app instalada usa Documentos\\El Taller de Aurora', () => {
    const root = storage.resolveRoot({ env: {}, isPackaged: true, documentsDir: 'C:/Docs', appDir: 'C:/App' });
    expect(root).toBe(path.join('C:/Docs', 'El Taller de Aurora'));
  });

  it('en desarrollo usa .dev-data dentro del repositorio', () => {
    const root = storage.resolveRoot({ env: {}, isPackaged: false, documentsDir: 'C:/Docs', appDir: 'C:/Repo' });
    expect(root).toBe(path.join('C:/Repo', '.dev-data'));
  });
});

describe('readCollection / writeCollection', () => {
  it('devuelve una lista vacía si el fichero no existe', () => {
    expect(storage.readCollection(paths, 'materials')).toEqual([]);
  });

  it('guarda y vuelve a leer la misma lista', () => {
    const items = [{ id: '1', name: 'Resina' }, { id: '2', name: 'Mica' }];
    storage.writeCollection(paths, 'materials', items);
    expect(storage.readCollection(paths, 'materials')).toEqual(items);
  });

  it('no deja ficheros temporales tras guardar', () => {
    storage.writeCollection(paths, 'tools', [{ id: 't' }]);
    expect(fs.readdirSync(paths.data).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('acepta ficheros con BOM (guardados con el Bloc de notas)', () => {
    writeRaw('clients.json', '\uFEFF[{"id":"c1"}]');
    expect(storage.readCollection(paths, 'clients')).toEqual([{ id: 'c1' }]);
  });

  it('lanza DataReadError si el JSON está corrupto, en lugar de devolver una lista vacía', () => {
    writeRaw('materials.json', '[{"id": "1", "name": "Resi');
    expect(() => storage.readCollection(paths, 'materials')).toThrow(storage.DataReadError);
  });

  it('lanza DataReadError si el contenido no es una lista', () => {
    writeRaw('materials.json', '{"id": "1"}');
    expect(() => storage.readCollection(paths, 'materials')).toThrow(/no es una lista/);
  });

  it('no escribe algo que no sea una lista', () => {
    expect(() => storage.writeCollection(paths, 'materials', { id: 1 })).toThrow();
    expect(fs.existsSync(path.join(paths.data, 'materials.json'))).toBe(false);
  });

  it('rechaza colecciones desconocidas', () => {
    expect(() => storage.readCollection(paths, '../secreto')).toThrow(/desconocida/);
    expect(() => storage.writeCollection(paths, 'variants', [])).toThrow(/desconocida/);
  });
});

describe('migración desde la carpeta data antigua', () => {
  function copyFixtures(): string {
    const legacy = path.join(tmp, 'app-antigua', 'data');
    fs.cpSync(FIXTURES, legacy, { recursive: true });
    return legacy;
  }

  it('encuentra la carpeta antigua con datos y descarta las vacías o inexistentes', () => {
    const legacy = copyFixtures();
    const empty = path.join(tmp, 'vacia');
    fs.mkdirSync(empty);
    expect(storage.findLegacyDataDir([empty, path.join(tmp, 'no-existe'), legacy], paths)).toBe(path.resolve(legacy));
  });

  it('si hay varias, elige la que tiene cambios más recientes', () => {
    const older = copyFixtures();
    const newer = path.join(tmp, 'otra', 'data');
    fs.mkdirSync(newer, { recursive: true });
    fs.writeFileSync(path.join(newer, 'clients.json'), '[]');
    const past = new Date('2023-01-01');
    for (const f of fs.readdirSync(older)) fs.utimesSync(path.join(older, f), past, past);
    expect(storage.findLegacyDataDir([older, newer], paths)).toBe(path.resolve(newer));
  });

  it('nunca propone migrar desde la propia carpeta de datos', () => {
    storage.writeCollection(paths, 'clients', []);
    expect(storage.findLegacyDataDir([paths.data], paths)).toBeUndefined();
  });

  it('copia todas las listas y las imágenes, y conserva la carpeta antigua', () => {
    const legacy = copyFixtures();
    const before = fs.readFileSync(path.join(legacy, 'materials.json'), 'utf8');

    const report = storage.migrateLegacyData(paths, legacy);

    expect(report.collections.sort()).toEqual(['categories', 'clients', 'materials', 'orders', 'products', 'purchases', 'sales', 'tools']);
    expect(report.images).toBe(5);
    expect(report.skipped).toEqual([]);
    expect(storage.readCollection(paths, 'materials')).toHaveLength(4);
    expect(fs.readdirSync(paths.images)).toHaveLength(5);
    // La carpeta antigua sigue intacta, con un LEEME añadido.
    expect(fs.readFileSync(path.join(legacy, 'materials.json'), 'utf8')).toBe(before);
    expect(fs.readdirSync(legacy).some((f) => f.startsWith('LEEME'))).toBe(true);
  });

  it('cambia las rutas de imagen de otro equipo por las de la carpeta nueva', () => {
    const legacy = copyFixtures();
    storage.migrateLegacyData(paths, legacy);

    const material = storage.readCollection(paths, 'materials').find((m: any) => m.name === 'test');
    expect(material.image).toBe(storage.toForwardSlashes(path.join(paths.images, 'ac4ac05d-075c-47db-8c51-314d73de260b.jpg')));
    expect(fs.existsSync(material.image)).toBe(true);
  });

  it('deja como está la ruta de una imagen que no existía en la carpeta antigua', () => {
    const legacy = copyFixtures();
    storage.migrateLegacyData(paths, legacy);

    const product = storage.readCollection(paths, 'products').find((p: any) => p.variants?.some((v: any) => v.image?.includes('6b872e25')));
    const variant = product.variants.find((v: any) => v.image?.includes('6b872e25'));
    expect(variant.image).toBe('D:/Workspace/Electron/epoxy/data/images/6b872e25-b281-42dd-acdb-0b9a8b8db01a.jpg');
  });

  it('copia tal cual un fichero corrupto (sin perderlo) y lo indica en el informe', () => {
    const legacy = copyFixtures();
    fs.writeFileSync(path.join(legacy, 'sales.json'), '[{"roto"');
    const report = storage.migrateLegacyData(paths, legacy);
    expect(report.skipped).toEqual(['sales.json']);
    expect(fs.readFileSync(path.join(paths.data, 'sales.json'), 'utf8')).toBe('[{"roto"');
    expect(() => storage.readCollection(paths, 'sales')).toThrow(storage.DataReadError);
  });
});

describe('búsqueda de datos antiguos en otras carpetas', () => {
  function makeLegacy(...parts: string[]): string {
    const dir = path.join(tmp, ...parts, 'data');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'materials.json'), '[]');
    return dir;
  }

  it('encuentra la carpeta data de la versión antigua aunque esté en otra carpeta del Escritorio', () => {
    const desktop = path.join(tmp, 'Escritorio');
    const legacy = makeLegacy('Escritorio', 'El Taller de Aurora - Gestion-win32-x64');
    expect(storage.findDataFolders([desktop])).toEqual([legacy]);
  });

  it('no baja más niveles de los indicados', () => {
    const base = path.join(tmp, 'base');
    makeLegacy('base', 'a', 'b', 'c');
    expect(storage.findDataFolders([base], { maxDepth: 3 })).toEqual([]);
    expect(storage.findDataFolders([base], { maxDepth: 4 })).toHaveLength(1);
  });

  it('ignora carpetas data que no son de la app, node_modules y carpetas ocultas', () => {
    const base = path.join(tmp, 'base');
    fs.mkdirSync(path.join(base, 'otro-programa', 'data'), { recursive: true });
    fs.writeFileSync(path.join(base, 'otro-programa', 'data', 'config.json'), '{}');
    makeLegacy('base', 'node_modules', 'x');
    makeLegacy('base', '.oculta');
    expect(storage.findDataFolders([base])).toEqual([]);
  });

  it('no falla con carpetas base que no existen', () => {
    expect(storage.findDataFolders([path.join(tmp, 'no-existe'), ''])).toEqual([]);
  });

  it('acepta tanto la carpeta data como la carpeta de la app que la contiene', () => {
    const legacy = makeLegacy('app-antigua');
    expect(storage.resolveLegacyDataDir(legacy)).toBe(legacy);
    expect(storage.resolveLegacyDataDir(path.join(tmp, 'app-antigua'))).toBe(legacy);
    expect(storage.resolveLegacyDataDir(tmp)).toBeUndefined();
  });

  it('importar sustituyendo deja vacías las listas que no estaban en la carpeta antigua', () => {
    storage.writeCollection(paths, 'sales', [{ id: 'venta-nueva' }]);
    const legacy = makeLegacy('app-antigua');
    storage.migrateLegacyData(paths, legacy, { replace: true });
    expect(storage.readCollection(paths, 'materials')).toEqual([]);
    expect(storage.readCollection(paths, 'sales')).toEqual([]);
  });

  it('migrar sin sustituir conserva las listas que no estaban en la carpeta antigua', () => {
    storage.writeCollection(paths, 'sales', [{ id: 'venta-nueva' }]);
    storage.migrateLegacyData(paths, makeLegacy('app-antigua'));
    expect(storage.readCollection(paths, 'sales')).toEqual([{ id: 'venta-nueva' }]);
  });

  it('importar sustituyendo conserva los ajustes, que la versión antigua no tenía', () => {
    const settings = [{ id: 'ajustes', pricing: { contingencyPercent: 15, markup: 2.5 } }];
    storage.writeCollection(paths, 'settings', settings);
    storage.migrateLegacyData(paths, makeLegacy('app-antigua'), { replace: true });
    expect(storage.readCollection(paths, 'settings')).toEqual(settings);
  });
});

describe('ajustes', () => {
  it('tener solo ajustes no cuenta como tener datos (no impide traer los datos antiguos)', () => {
    storage.writeCollection(paths, 'settings', [{ id: 'ajustes' }]);
    expect(storage.hasData(paths)).toBe(false);
  });

  it('las copias de seguridad incluyen los ajustes', () => {
    storage.writeCollection(paths, 'materials', [{ id: '1' }]);
    storage.writeCollection(paths, 'settings', [{ id: 'ajustes' }]);
    expect(storage.createBackup(paths, { reason: 'manual' }).files.sort()).toEqual(['materials.json', 'settings.json']);
  });
});

describe('copias de seguridad', () => {
  const at = (iso: string) => new Date(iso);

  it('no crea copia si no hay datos', () => {
    expect(storage.createBackup(paths, { reason: 'auto' })).toBeUndefined();
    expect(storage.listBackups(paths)).toEqual([]);
  });

  it('crea una copia con todos los ficheros de datos', () => {
    storage.writeCollection(paths, 'materials', [{ id: '1' }]);
    storage.writeCollection(paths, 'sales', [{ id: 'v' }]);
    const backup = storage.createBackup(paths, { reason: 'manual', now: at('2026-12-18T19:30:05') });
    expect(backup.id).toBe('2026-12-18_19-30-05_manual');
    expect(backup.reason).toBe('manual');
    expect(backup.files.sort()).toEqual(['materials.json', 'sales.json']);
  });

  it('dos copias en el mismo segundo no se pisan', () => {
    storage.writeCollection(paths, 'materials', [{ id: '1' }]);
    const now = at('2026-12-18T19:30:05');
    const a = storage.createBackup(paths, { reason: 'manual', now });
    const b = storage.createBackup(paths, { reason: 'manual', now });
    expect(a.id).not.toBe(b.id);
    expect(storage.listBackups(paths)).toHaveLength(2);
  });

  it('lista las copias de la más reciente a la más antigua', () => {
    storage.writeCollection(paths, 'materials', [{ id: '1' }]);
    storage.createBackup(paths, { reason: 'auto', now: at('2026-12-01T10:00:00') });
    storage.createBackup(paths, { reason: 'manual', now: at('2026-12-03T10:00:00') });
    storage.createBackup(paths, { reason: 'auto', now: at('2026-12-02T10:00:00') });
    expect(storage.listBackups(paths).map((b: any) => b.id)).toEqual([
      '2026-12-03_10-00-00_manual',
      '2026-12-02_10-00-00_auto',
      '2026-12-01_10-00-00_auto',
    ]);
  });

  it('conserva solo las N copias automáticas más recientes, pero nunca borra las manuales', () => {
    storage.writeCollection(paths, 'materials', [{ id: '1' }]);
    storage.createBackup(paths, { reason: 'manual', now: at('2026-11-01T10:00:00') });
    for (let day = 1; day <= 5; day++) {
      storage.createBackup(paths, { reason: 'auto', now: at(`2026-12-0${day}T10:00:00`), keep: 3 });
    }
    const ids = storage.listBackups(paths).map((b: any) => b.id);
    expect(ids).toEqual([
      '2026-12-05_10-00-00_auto',
      '2026-12-04_10-00-00_auto',
      '2026-12-03_10-00-00_auto',
      '2026-11-01_10-00-00_manual',
    ]);
  });

  it('ignora carpetas que no son copias', () => {
    fs.mkdirSync(path.join(paths.backups, 'mis cosas'));
    expect(storage.listBackups(paths)).toEqual([]);
  });

  it('rechaza tipos de copia desconocidos', () => {
    storage.writeCollection(paths, 'materials', [{ id: '1' }]);
    expect(() => storage.createBackup(paths, { reason: '../../fuera' })).toThrow();
  });
});

describe('restaurar una copia', () => {
  it('recupera los datos de la copia y guarda antes el estado actual', () => {
    storage.writeCollection(paths, 'materials', [{ id: 'antiguo' }]);
    const backup = storage.createBackup(paths, { reason: 'manual', now: new Date('2026-12-01T10:00:00') });
    storage.writeCollection(paths, 'materials', [{ id: 'nuevo' }]);

    const result = storage.restoreBackup(paths, backup.id);

    expect(storage.readCollection(paths, 'materials')).toEqual([{ id: 'antiguo' }]);
    expect(result.safetyBackup.reason).toBe('antes-de-restaurar');
    const safetyFile = path.join(paths.backups, result.safetyBackup.id, 'materials.json');
    expect(JSON.parse(fs.readFileSync(safetyFile, 'utf8'))).toEqual([{ id: 'nuevo' }]);
  });

  it('las listas que no existían en la copia quedan vacías', () => {
    storage.writeCollection(paths, 'materials', [{ id: 'm' }]);
    const backup = storage.createBackup(paths, { reason: 'manual', now: new Date('2026-12-01T10:00:00') });
    storage.writeCollection(paths, 'sales', [{ id: 'v' }]);

    storage.restoreBackup(paths, backup.id);

    expect(storage.readCollection(paths, 'sales')).toEqual([]);
  });

  it('no toca nada si la copia está dañada', () => {
    storage.writeCollection(paths, 'materials', [{ id: 'm' }]);
    const backup = storage.createBackup(paths, { reason: 'manual', now: new Date('2026-12-01T10:00:00') });
    fs.writeFileSync(path.join(paths.backups, backup.id, 'materials.json'), '[roto');
    storage.writeCollection(paths, 'materials', [{ id: 'actual' }]);

    expect(() => storage.restoreBackup(paths, backup.id)).toThrow();
    expect(storage.readCollection(paths, 'materials')).toEqual([{ id: 'actual' }]);
    expect(storage.listBackups(paths)).toHaveLength(1);
  });

  it('rechaza una copia que no existe', () => {
    expect(() => storage.restoreBackup(paths, '../../datos')).toThrow(/No existe/);
  });
});

describe('exportar y utilidades', () => {
  it('copia los datos y las imágenes a otra carpeta', () => {
    storage.writeCollection(paths, 'materials', [{ id: '1' }]);
    fs.writeFileSync(path.join(paths.images, 'foto.jpg'), 'jpg');
    const usb = path.join(tmp, 'pendrive');
    fs.mkdirSync(usb);

    const dest = storage.exportData(paths, usb, new Date('2026-12-18T19:30:05'));

    expect(path.basename(dest)).toBe('El Taller de Aurora - copia 2026-12-18_19-30-05');
    expect(fs.existsSync(path.join(dest, 'materials.json'))).toBe(true);
    expect(fs.existsSync(path.join(dest, 'imagenes', 'foto.jpg'))).toBe(true);
  });

  it('isInside solo acepta rutas dentro de la carpeta', () => {
    expect(storage.isInside(path.join(paths.images, 'a.jpg'), paths.images)).toBe(true);
    expect(storage.isInside(path.join(paths.images, '..', 'materials.json'), paths.images)).toBe(false);
    expect(storage.isInside(paths.images, paths.images)).toBe(false);
    expect(storage.isInside('C:/Windows/system32/x.dll', paths.images)).toBe(false);
  });
});
