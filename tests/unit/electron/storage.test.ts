import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const storage = require('../../../electron/storage.js');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const database = require('../../../electron/database.js');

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

function copyFixtures(): string {
  const legacy = path.join(tmp, 'app-antigua', 'data');
  fs.cpSync(FIXTURES, legacy, { recursive: true });
  return legacy;
}

describe('resolveRoot', () => {
  it('usa TALLER_DATA_DIR cuando está definida', () => {
    const root = storage.resolveRoot({ env: { TALLER_DATA_DIR: tmp }, isPackaged: true, documentsDir: 'D:/Docs', appDir: 'C:/app' });
    expect(root).toBe(path.resolve(tmp));
  });

  it('con la app instalada usa Documentos\\El Taller de Aurora', () => {
    const root = storage.resolveRoot({ env: {}, isPackaged: true, documentsDir: 'D:/Docs', appDir: 'C:/app' });
    expect(root).toBe(path.join('D:/Docs', 'El Taller de Aurora'));
  });

  it('en desarrollo usa .dev-data dentro del repositorio', () => {
    const root = storage.resolveRoot({ env: {}, isPackaged: false, documentsDir: 'D:/Docs', appDir: 'C:/app' });
    expect(root).toBe(path.join('C:/app', '.dev-data'));
  });

  it('la base de datos va dentro de la carpeta de datos', () => {
    expect(paths.database).toBe(path.join(tmp, 'root', 'datos', 'taller.db'));
    expect(paths.images).toBe(path.join(tmp, 'root', 'datos', 'imagenes'));
  });

  it('las listas en ficheros son las mismas que las tablas de la base de datos', () => {
    expect(Object.keys(storage.COLLECTIONS).sort()).toEqual([...database.COLLECTION_NAMES].sort());
  });
});

describe('leer una carpeta de ficheros JSON', () => {
  it('lee todas las listas de la versión antigua', () => {
    const json = storage.readJsonFolder(copyFixtures());
    expect(Object.keys(json.collections).sort()).toEqual(['categories', 'clients', 'materials', 'orders', 'products', 'purchases', 'sales', 'tools']);
    expect(json.collections.materials).toHaveLength(4);
    expect(json.unreadable).toEqual([]);
  });

  it('acepta ficheros con BOM (guardados con el Bloc de notas)', () => {
    fs.writeFileSync(path.join(tmp, 'clients.json'), '\uFEFF[{"id":"c1"}]', 'utf8');
    expect(storage.readJsonFolder(tmp).collections.clients).toEqual([{ id: 'c1' }]);
  });

  it('separa los ficheros dañados o que no son una lista, con su contenido original', () => {
    fs.writeFileSync(path.join(tmp, 'sales.json'), '[{"roto"');
    fs.writeFileSync(path.join(tmp, 'clients.json'), '{"id":"c1"}');
    const json = storage.readJsonFolder(tmp);
    expect(json.collections).toEqual({});
    expect(json.unreadable.map((u: any) => u.file).sort()).toEqual(['clients.json', 'sales.json']);
    expect(json.unreadable.find((u: any) => u.file === 'sales.json').original).toBe('[{"roto"');
  });
});

describe('buscar los datos de la versión antigua', () => {
  function makeLegacy(...parts: string[]): string {
    const dir = path.join(tmp, ...parts, 'data');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'materials.json'), '[]');
    return dir;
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

  it('nunca propone traer datos de la propia carpeta de datos ni de version-anterior', () => {
    fs.writeFileSync(path.join(paths.data, 'clients.json'), '[]');
    fs.mkdirSync(paths.previousVersion);
    fs.writeFileSync(path.join(paths.previousVersion, 'clients.json'), '[]');
    expect(storage.findLegacyDataDir([paths.data, paths.previousVersion], paths)).toBeUndefined();
  });

  it('tener solo ajustes no cuenta como carpeta de datos', () => {
    fs.writeFileSync(path.join(tmp, 'settings.json'), '[]');
    expect(storage.containsCollections(tmp)).toBe(false);
  });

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

  it('deja de buscar cuando se acaba el tiempo (se hace antes de abrir la ventana)', () => {
    const first = makeLegacy('a', 'antigua');
    makeLegacy('b', 'antigua');
    // Cada carpeta que se mira «tarda» un segundo. Se miran por niveles (a, b, a/antigua, b/antigua):
    // con 3,5 s da tiempo a mirar tres, y la de b no se llega a ver.
    let clock = 0;
    const now = () => (clock += 1000);

    expect(storage.findDataFolders([path.join(tmp, 'a'), path.join(tmp, 'b')], { maxMs: 3500, now })).toEqual([first]);
    expect(storage.findDataFolders([path.join(tmp, 'a'), path.join(tmp, 'b')])).toHaveLength(2);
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

  it('pasa los ficheros JSON a version-anterior con un LEEME, sin borrar nada', () => {
    fs.writeFileSync(path.join(paths.data, 'materials.json'), '[{"id":"m"}]');
    fs.writeFileSync(path.join(paths.data, 'settings.json'), '[]');

    expect(storage.moveJsonToPreviousVersion(paths).sort()).toEqual(['materials.json', 'settings.json']);

    expect(fs.existsSync(path.join(paths.data, 'materials.json'))).toBe(false);
    expect(fs.readFileSync(path.join(paths.previousVersion, 'materials.json'), 'utf8')).toBe('[{"id":"m"}]');
    expect(fs.existsSync(path.join(paths.previousVersion, 'LEEME.txt'))).toBe(true);
  });
});

describe('fotos', () => {
  it('isImageName solo acepta nombres de fichero, sin carpetas', () => {
    expect(storage.isImageName('4a7a7e47.jpg')).toBe(true);
    for (const bad of ['', '.', '..', '../datos/taller.db', 'C:/x.jpg', 'a\\b.jpg', 'imagenes/x.jpg', 42, undefined]) {
      expect(storage.isImageName(bad)).toBe(false);
    }
  });

  it('copia las fotos de la carpeta images de la versión antigua', () => {
    expect(storage.copyImages(copyFixtures(), paths)).toBe(5);
    expect(fs.readdirSync(paths.images)).toHaveLength(5);
  });

  it('deja solo el nombre de las fotos que están en la carpeta de fotos (D7)', () => {
    const legacy = copyFixtures();
    storage.copyImages(legacy, paths);
    const { materials, products } = storage.readJsonFolder(legacy).collections;
    storage.normalizeImagePaths(materials, paths);
    storage.normalizeImagePaths(products, paths);

    expect(materials.find((m: any) => m.name === 'test').image).toBe('ac4ac05d-075c-47db-8c51-314d73de260b.jpg');
    expect(products.find((p: any) => p.image).image).toBe('4a7a7e47-4635-439c-a50c-f86b6623b6cb.jpg');
  });

  it('deja como está la ruta de una foto que no está en la carpeta de fotos (no se pierde nada)', () => {
    const legacy = copyFixtures();
    storage.copyImages(legacy, paths);
    const products = storage.readJsonFolder(legacy).collections.products;
    storage.normalizeImagePaths(products, paths);

    const variant = products.flatMap((p: any) => p.variants ?? []).find((v: any) => v.image?.includes('6b872e25'));
    expect(variant.image).toBe('D:/Workspace/Electron/epoxy/data/images/6b872e25-b281-42dd-acdb-0b9a8b8db01a.jpg');
  });

  it('isInside solo acepta rutas dentro de la carpeta', () => {
    expect(storage.isInside(path.join(paths.images, 'a.jpg'), paths.images)).toBe(true);
    expect(storage.isInside(path.join(paths.images, '..', 'taller.db'), paths.images)).toBe(false);
    expect(storage.isInside(paths.images, paths.images)).toBe(false);
    expect(storage.isInside('C:/Windows/system32/x.dll', paths.images)).toBe(false);
  });
});

describe('carpetas de copias de seguridad', () => {
  const at = (iso: string) => new Date(iso);
  const makeBackup = (reason: string, iso: string) => {
    const { dir } = storage.newBackupDir(paths, reason, at(iso));
    fs.writeFileSync(path.join(dir, 'taller.db'), '');
  };

  it('nombra la copia con la fecha y el motivo, y dos en el mismo segundo no se pisan', () => {
    const a = storage.newBackupDir(paths, 'manual', at('2026-12-18T19:30:05'));
    const b = storage.newBackupDir(paths, 'manual', at('2026-12-18T19:30:05'));
    expect(a.id).toBe('2026-12-18_19-30-05_manual');
    expect(b.id).not.toBe(a.id);
  });

  it('rechaza tipos de copia desconocidos', () => {
    expect(() => storage.newBackupDir(paths, '../../fuera', new Date())).toThrow();
  });

  it('lista las copias de la más reciente a la más antigua, con sus ficheros', () => {
    makeBackup('auto', '2026-12-01T10:00:00');
    makeBackup('manual', '2026-12-03T10:00:00');
    makeBackup('auto', '2026-12-02T10:00:00');
    const backups = storage.listBackups(paths);
    expect(backups.map((b: any) => b.id)).toEqual([
      '2026-12-03_10-00-00_manual',
      '2026-12-02_10-00-00_auto',
      '2026-12-01_10-00-00_auto',
    ]);
    expect(backups[0]).toMatchObject({ reason: 'manual', files: ['taller.db'] });
  });

  it('conserva solo las N copias más recientes de un tipo, sin tocar las de otros tipos', () => {
    makeBackup('manual', '2026-11-01T10:00:00');
    makeBackup('antes-de-actualizar', '2026-11-02T10:00:00');
    for (let day = 1; day <= 5; day++) {
      makeBackup('auto', `2026-12-0${day}T10:00:00`);
    }
    storage.pruneBackups(paths, 'auto', 3);
    expect(storage.listBackups(paths).map((b: any) => b.id)).toEqual([
      '2026-12-05_10-00-00_auto',
      '2026-12-04_10-00-00_auto',
      '2026-12-03_10-00-00_auto',
      '2026-11-02_10-00-00_antes-de-actualizar',
      '2026-11-01_10-00-00_manual',
    ]);
  });

  it('solo se borran solas las copias automáticas y las de antes de actualizar', () => {
    expect(storage.KEEP_BACKUPS).toEqual({ 'auto': 30, 'antes-de-actualizar': 10 });
  });

  it('ignora carpetas que no son copias', () => {
    fs.mkdirSync(path.join(paths.backups, 'mis cosas'));
    expect(storage.listBackups(paths)).toEqual([]);
  });
});
