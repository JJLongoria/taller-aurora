import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const storage = require('../../../electron/storage.js');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { Store } = require('../../../electron/store.js');

const FIXTURES = path.resolve(__dirname, '../../fixtures/legacy-data');

let tmp: string;
let paths: ReturnType<typeof storage.getPaths>;
let store: any;

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'taller-store-'));
  paths = storage.getPaths(path.join(tmp, 'root'));
});

afterEach(() => {
  store?.close();
  store = undefined;
  fs.rmSync(tmp, { recursive: true, force: true });
});

function openStore() {
  store?.close();
  store = new Store(paths).open();
  return store;
}

function copyFixtures(): string {
  const legacy = path.join(tmp, 'app-antigua', 'data');
  fs.cpSync(FIXTURES, legacy, { recursive: true });
  return legacy;
}

/** Deja ficheros como los guardaba la versión con JSON (Fases 0 y 1) en `datos/`. */
function writeJson(files: Record<string, unknown>) {
  fs.mkdirSync(paths.data, { recursive: true });
  for (const [file, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(paths.data, file), typeof content === 'string' ? content : JSON.stringify(content));
  }
}

const save = (collections: Record<string, any>) => store.saveChanges({ collections });

describe('al arrancar', () => {
  it('sin datos anteriores, empieza vacía y no hace copia', () => {
    const report = openStore().start();
    expect(report).toEqual({ errors: [] });
    expect(store.hasData()).toBe(false);
    expect(store.listBackups()).toEqual([]);
  });

  it('pasa a la base de datos los ficheros JSON de la versión anterior y los guarda en version-anterior', () => {
    const image = path.join(paths.images, 'foto.jpg');
    fs.mkdirSync(paths.images, { recursive: true });
    fs.writeFileSync(image, 'jpg');
    writeJson({
      'materials.json': [{ id: 'm', name: 'Resina', quantity: 200, image: storage.toForwardSlashes(image) }],
      'settings.json': [{ id: 'ajustes', pricing: { contingencyPercent: 20, markup: 2 } }],
    });

    const report = openStore().start();

    expect(report.migration).toMatchObject({ kind: 'json', collections: ['materials', 'settings'], skipped: [] });
    expect(store.load('materials')).toEqual([{ id: 'm', name: 'Resina', quantity: 200, image: 'foto.jpg' }]);
    expect(store.load('settings')).toEqual([{ id: 'ajustes', pricing: { contingencyPercent: 20, markup: 2 } }]);
    expect(store.stockMovements('m')).toMatchObject([{ reason: 'inicial', quantity: 200 }]);
    expect(fs.existsSync(path.join(paths.data, 'materials.json'))).toBe(false);
    expect(fs.existsSync(path.join(paths.previousVersion, 'materials.json'))).toBe(true);
    expect(report.autoBackup.files).toEqual(['taller.db']);
  });

  it('trae los datos de la carpeta data de la versión antigua, con sus fotos, y deja un LEEME', () => {
    const legacy = copyFixtures();
    const before = fs.readFileSync(path.join(legacy, 'materials.json'), 'utf8');

    const report = openStore().start({ legacyCandidates: () => [path.join(tmp, 'no-existe'), legacy] });

    expect(report.migration).toMatchObject({ kind: 'legacy', from: path.resolve(legacy), images: 5, skipped: [] });
    expect(report.migration.collections.sort()).toEqual(['categories', 'clients', 'materials', 'orders', 'products', 'purchases', 'sales', 'tools']);
    expect(store.load('materials')).toHaveLength(4);
    expect(store.load('materials').find((m: any) => m.name === 'test').image).toBe('ac4ac05d-075c-47db-8c51-314d73de260b.jpg');
    expect(fs.readdirSync(paths.images)).toHaveLength(5);
    // La carpeta antigua sigue intacta, con un LEEME añadido.
    expect(fs.readFileSync(path.join(legacy, 'materials.json'), 'utf8')).toBe(before);
    expect(fs.readdirSync(legacy).some((f) => f.startsWith('LEEME'))).toBe(true);
  });

  it('sabe qué fotos se han quedado con su ruta completa (no estaban en la carpeta de fotos)', () => {
    const legacy = copyFixtures();
    openStore().start({ legacyCandidates: () => [legacy] });

    const images = store.externalImages();

    expect(images).toContain('D:/Workspace/Electron/epoxy/data/images/6b872e25-b281-42dd-acdb-0b9a8b8db01a.jpg');
    expect(images.every((image: string) => image.includes('/') || image.includes('\\'))).toBe(true);
    expect(images).not.toContain('ac4ac05d-075c-47db-8c51-314d73de260b.jpg');
  });

  it('un fichero dañado se guarda tal cual, su lista queda bloqueada y se indica en el informe', () => {
    writeJson({ 'materials.json': [{ id: 'm' }], 'sales.json': '[{"roto"' });

    const report = openStore().start();

    expect(report.migration.skipped).toEqual(['sales.json']);
    expect(() => store.load('sales')).toThrow(/sales.json/);
    expect(() => store.externalImages()).toThrow(/sales.json/);
    expect(() => save({ sales: { upsert: [{ id: 'v' }] } })).toThrow();
    expect(store.load('materials')).toEqual([{ id: 'm' }]);
    expect(fs.readFileSync(path.join(paths.previousVersion, 'sales.json'), 'utf8')).toBe('[{"roto"');
  });

  it('no vuelve a traer nada una vez que hay datos, ni aunque luego se borren todos', () => {
    const legacy = copyFixtures();
    openStore().start();
    save({ clients: { upsert: [{ id: 'c' }] } });
    save({ clients: { delete: ['c'] } });

    const report = openStore().start({ legacyCandidates: () => [legacy] });

    expect(report.migration).toBeUndefined();
    expect(store.load('materials')).toEqual([]);
  });

  it('si los ficheros JSON solo tenían ajustes, busca además los datos de la versión antigua', () => {
    writeJson({ 'settings.json': [{ id: 'ajustes' }] });
    const report = openStore().start({ legacyCandidates: () => [copyFixtures()] });
    expect(report.migration.kind).toBe('legacy');
    expect(store.load('settings')).toEqual([{ id: 'ajustes' }]);
    expect(store.load('materials')).toHaveLength(4);
  });

  it('hace una copia automática en cada arranque y conserva solo las 30 últimas', () => {
    openStore().start();
    save({ clients: { upsert: [{ id: 'c' }] } });
    for (let day = 1; day <= 32; day++) {
      store.createBackup({ reason: 'auto', now: new Date(2026, 0, day, 10) });
    }
    expect(store.listBackups()).toHaveLength(30);
  });

  it('de las copias de antes de actualizar guarda las 10 últimas, y nunca borra las que haces tú', () => {
    openStore().start();
    save({ clients: { upsert: [{ id: 'c' }] } });
    store.createBackup({ reason: 'manual', now: new Date(2025, 0, 1, 10) });
    for (let day = 1; day <= 12; day++) {
      store.createBackup({ reason: 'antes-de-actualizar', now: new Date(2026, 0, day, 10) });
    }
    const reasons = store.listBackups().map((backup: any) => backup.reason);
    expect(reasons.filter((reason: string) => reason === 'antes-de-actualizar')).toHaveLength(10);
    expect(reasons).toContain('manual');
  });
});

describe('copias de seguridad', () => {
  beforeEach(() => {
    openStore().start();
  });

  it('no crea copia si no hay datos', () => {
    expect(store.createBackup({ reason: 'manual' })).toBeUndefined();
  });

  it('copia toda la base de datos, ajustes incluidos', () => {
    save({ materials: { upsert: [{ id: 'm' }] }, settings: { upsert: [{ id: 'ajustes' }] } });
    const backup = store.createBackup({ reason: 'manual', now: new Date('2026-12-18T19:30:05') });
    expect(backup).toMatchObject({ id: '2026-12-18_19-30-05_manual', reason: 'manual', files: ['taller.db'] });
  });

  it('restaurar recupera los datos de la copia y guarda antes el estado actual', () => {
    save({ materials: { upsert: [{ id: 'antiguo', quantity: 1 }] } });
    const backup = store.createBackup({ reason: 'manual', now: new Date('2026-12-01T10:00:00') });
    save({ materials: { upsert: [{ id: 'nuevo', quantity: 2 }] }, sales: { upsert: [{ id: 'v' }] } });

    const result = store.restoreBackup(backup.id);

    expect(store.load('materials')).toEqual([{ id: 'antiguo', quantity: 1 }]);
    expect(store.load('sales')).toEqual([]);
    expect(result.safetyBackup.reason).toBe('antes-de-restaurar');
    store.restoreBackup(result.safetyBackup.id);
    expect(store.load('materials').map((m: any) => m.id)).toEqual(['antiguo', 'nuevo']);
  });

  it('restaura también las copias de la versión con ficheros JSON', () => {
    save({ materials: { upsert: [{ id: 'actual' }] } });
    const old = path.join(paths.backups, '2026-12-01_10-00-00_auto');
    fs.mkdirSync(old, { recursive: true });
    fs.writeFileSync(path.join(old, 'materials.json'), JSON.stringify([{ id: 'de-la-copia', quantity: 3 }]));

    store.restoreBackup('2026-12-01_10-00-00_auto');

    expect(store.load('materials')).toEqual([{ id: 'de-la-copia', quantity: 3 }]);
    expect(store.load('settings')).toEqual([]);
    expect(store.stockMovements('de-la-copia')).toMatchObject([{ reason: 'inicial', quantity: 3 }]);
  });

  it('no toca nada si la copia está dañada', () => {
    save({ materials: { upsert: [{ id: 'm' }] } });
    const backup = store.createBackup({ reason: 'manual', now: new Date('2026-12-01T10:00:00') });
    fs.writeFileSync(path.join(paths.backups, backup.id, 'taller.db'), 'roto');
    save({ materials: { upsert: [{ id: 'actual' }] } });

    expect(() => store.restoreBackup(backup.id)).toThrow(/dañada/);
    expect(store.load('materials').map((m: any) => m.id)).toEqual(['m', 'actual']);
    expect(store.listBackups()).toHaveLength(1);
  });

  it('rechaza una copia que no existe', () => {
    expect(() => store.restoreBackup('../../datos')).toThrow(/No existe/);
  });

  it('exportar copia la base de datos y las fotos a otra carpeta', () => {
    save({ materials: { upsert: [{ id: '1' }] } });
    fs.writeFileSync(path.join(paths.images, 'foto.jpg'), 'jpg');
    const usb = path.join(tmp, 'pendrive');
    fs.mkdirSync(usb);

    const dest = store.exportData(usb, new Date('2026-12-18T19:30:05'));

    expect(path.basename(dest)).toBe('El Taller de Aurora - copia 2026-12-18_19-30-05');
    expect(fs.existsSync(path.join(dest, 'taller.db'))).toBe(true);
    expect(fs.existsSync(path.join(dest, 'imagenes', 'foto.jpg'))).toBe(true);
  });
});

describe('traer a mano los datos de la versión antigua', () => {
  beforeEach(() => {
    openStore().start();
  });

  it('acepta la carpeta del programa, sustituye los datos y antes hace una copia', () => {
    save({ sales: { upsert: [{ id: 'venta-nueva' }] } });
    const result = store.importFolder(path.dirname(copyFixtures()));
    expect(result.safetyBackup.reason).toBe('antes-de-importar');
    expect(store.load('materials')).toHaveLength(4);
    expect(store.load('sales').map((s: any) => s.id)).not.toContain('venta-nueva');
  });

  it('conserva los ajustes, que la versión antigua no tenía', () => {
    const settings = [{ id: 'ajustes', pricing: { contingencyPercent: 15, markup: 2.5 } }];
    save({ settings: { upsert: settings } });
    store.importFolder(copyFixtures());
    expect(store.load('settings')).toEqual(settings);
  });

  it('avisa si la carpeta elegida no tiene datos de la app', () => {
    expect(store.importFolder(tmp)).toEqual({ notFound: true, folder: tmp });
  });
});
