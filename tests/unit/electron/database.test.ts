import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const database = require('../../../electron/database.js');

let tmp: string;
let file: string;
let db: any;

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'taller-db-'));
  file = path.join(tmp, 'taller.db');
  db = database.openDatabase(file);
});

afterEach(() => {
  db?.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

const save = (collections: Record<string, any>, extra: Record<string, unknown> = {}) =>
  database.applyChanges(db, { collections, ...extra });

describe('abrir la base de datos', () => {
  it('crea todas las tablas y está vacía', () => {
    for (const collection of database.COLLECTION_NAMES) {
      expect(database.readCollection(db, collection)).toEqual([]);
    }
    expect(database.hasData(db)).toBe(false);
  });

  it('se puede cerrar y volver a abrir sin perder nada', () => {
    save({ clients: { upsert: [{ id: 'c1', name: 'Lucía' }] } });
    db.close();
    db = database.openDatabase(file);
    expect(database.readCollection(db, 'clients')).toEqual([{ id: 'c1', name: 'Lucía' }]);
  });

  it('no abre datos de una versión más nueva de la app', () => {
    db.exec('PRAGMA user_version = 99');
    db.close();
    db = undefined;
    expect(() => database.openDatabase(file)).toThrow(/versión más nueva/);
  });

  it('rechaza listas desconocidas', () => {
    expect(() => database.readCollection(db, 'usuarios; DROP TABLE materials')).toThrow(/desconocida/);
    expect(() => save({ usuarios: { upsert: [{ id: 'x' }] } })).toThrow(/desconocida/);
  });
});

describe('guardar cambios', () => {
  it('crea, sustituye y borra registros, y los devuelve en el orden en que se crearon', () => {
    save({ clients: { upsert: [{ id: 'b', name: 'Bea' }, { id: 'a', name: 'Ana' }] } });
    save({ clients: { upsert: [{ id: 'b', name: 'Beatriz', phone: '600' }] } });
    expect(database.readCollection(db, 'clients')).toEqual([{ id: 'b', name: 'Beatriz', phone: '600' }, { id: 'a', name: 'Ana' }]);

    save({ clients: { delete: ['b', 'no-existe'] } });
    expect(database.readCollection(db, 'clients')).toEqual([{ id: 'a', name: 'Ana' }]);
  });

  it('guarda el registro entero, con todos sus campos (también los que la app no conoce)', () => {
    const product = { id: 'p', name: 'Pendientes', variants: [{ id: 'v', materials: [{ materialId: 'm', quantity: 2 }] }], campoAntiguo: 1 };
    save({ products: { upsert: [product] } });
    expect(database.readCollection(db, 'products')).toEqual([product]);
  });

  it('o se guarda todo el lote o no se guarda nada', () => {
    save({ materials: { upsert: [{ id: 'm', quantity: 100 }] } });
    expect(() => save({
      materials: { upsert: [{ id: 'm', quantity: 50 }] },
      purchases: { upsert: [{ name: 'sin id' }] },
    })).toThrow(/sin id/);
    expect(database.readCollection(db, 'materials')).toEqual([{ id: 'm', quantity: 100 }]);
    expect(database.readCollection(db, 'purchases')).toEqual([]);
  });

  it('si falla a mitad de la transacción, deshace lo que ya había escrito', () => {
    save({ materials: { upsert: [{ id: 'm', quantity: 100 }] } });
    db.exec("INSERT INTO blocked_collections (collection, reason) VALUES ('sales', 'dañado')");
    expect(() => save({
      materials: { upsert: [{ id: 'm', quantity: 50 }] },
      sales: { upsert: [{ id: 'v' }] },
    })).toThrow(/no se pudo leer/);
    expect(database.readCollection(db, 'materials')).toEqual([{ id: 'm', quantity: 100 }]);
    expect(database.stockMovements(db, 'm')).toHaveLength(1);
  });

  it('rechaza motivos de movimiento desconocidos', () => {
    expect(() => save({ materials: { upsert: [{ id: 'm', quantity: 1 }] } }, { reason: 'regalo' })).toThrow(/Motivo/);
  });

  it('tener solo ajustes no cuenta como tener datos', () => {
    save({ settings: { upsert: [{ id: 'ajustes' }] } });
    expect(database.hasData(db)).toBe(false);
    save({ categories: { upsert: [{ id: 'k' }] } });
    expect(database.hasData(db)).toBe(true);
  });

  it('recuerda que ha tenido datos aunque luego se borren', () => {
    expect(database.hasEverHadData(db)).toBe(false);
    save({ clients: { upsert: [{ id: 'c' }] } });
    save({ clients: { delete: ['c'] } });
    expect(database.hasData(db)).toBe(false);
    expect(database.hasEverHadData(db)).toBe(true);
  });
});

describe('listas bloqueadas (no se pudieron leer al traerlas)', () => {
  beforeEach(() => {
    database.replaceData(db, {
      collections: { materials: [{ id: 'm', quantity: 1 }] },
      blocked: [{ collection: 'sales', reason: 'No se ha podido leer sales.json', original: '[{"roto"' }],
    });
  });

  it('leerlas lanza DataReadError en lugar de devolver una lista vacía', () => {
    expect(() => database.readCollection(db, 'sales')).toThrow(database.DataReadError);
    expect(database.readCollection(db, 'materials')).toHaveLength(1);
  });

  it('no se pueden guardar', () => {
    expect(() => save({ sales: { upsert: [{ id: 'v' }] } })).toThrow(/no se pudo leer/);
  });

  it('guardan su contenido original y cuentan como datos', () => {
    db.prepare("DELETE FROM materials").run();
    expect(database.hasData(db)).toBe(true);
    expect(db.prepare("SELECT original FROM blocked_collections WHERE collection = 'sales'").get().original).toBe('[{"roto"');
  });

  it('se desbloquean al sustituir sus datos (restaurar una copia o volver a traerlos)', () => {
    database.replaceData(db, { collections: { sales: [{ id: 'v' }] } });
    expect(database.readCollection(db, 'sales')).toEqual([{ id: 'v' }]);
  });
});

describe('movimientos del almacén', () => {
  const at = new Date('2026-12-18T10:00:00Z');

  it('apunta el alta de un material con cantidad, y nada si empieza a 0', () => {
    save({ materials: { upsert: [{ id: 'resina', name: 'Resina', quantity: 500 }, { id: 'aros', name: 'Aros', quantity: 0 }] } });
    expect(database.stockMovements(db, 'resina')).toMatchObject([{ reason: 'alta', delta: 500, quantity: 500, materialName: 'Resina' }]);
    expect(database.stockMovements(db, 'aros')).toEqual([]);
  });

  it('apunta cada cambio de cantidad con el motivo y la referencia del lote', () => {
    save({ materials: { upsert: [{ id: 'resina', quantity: 500 }] } });
    database.applyChanges(db, {
      reason: 'compra',
      ref: { collection: 'purchases', id: 'c1', label: 'C-00000001' },
      collections: { purchases: { upsert: [{ id: 'c1' }] }, materials: { upsert: [{ id: 'resina', quantity: 1500 }] } },
    }, { now: at });

    const [last] = database.stockMovements(db, 'resina');
    expect(last).toMatchObject({ date: at.toISOString(), reason: 'compra', delta: 1000, quantity: 1500, refCollection: 'purchases', refId: 'c1', refLabel: 'C-00000001' });
  });

  it('un cambio sin motivo es un ajuste a mano; si no cambia la cantidad no se apunta nada', () => {
    save({ materials: { upsert: [{ id: 'resina', name: 'Resina', quantity: 500 }] } });
    save({ materials: { upsert: [{ id: 'resina', name: 'Resina epoxi', quantity: 500 }] } });
    save({ materials: { upsert: [{ id: 'resina', name: 'Resina epoxi', quantity: 450.5 }] } });
    expect(database.stockMovements(db, 'resina').map((m: any) => [m.reason, m.delta])).toEqual([['ajuste', -49.5], ['alta', 500]]);
  });

  it('los movimientos se devuelven del más reciente al más antiguo', () => {
    save({ materials: { upsert: [{ id: 'm', quantity: 1 }] } });
    save({ materials: { upsert: [{ id: 'm', quantity: 2 }] } });
    save({ materials: { upsert: [{ id: 'm', quantity: 3 }] } });
    expect(database.stockMovements(db, 'm').map((m: any) => m.quantity)).toEqual([3, 2, 1]);
  });

  it('la suma de los movimientos de cada material es siempre su cantidad', () => {
    save({ materials: { upsert: [{ id: 'a', quantity: 0.1 }, { id: 'b', quantity: 10 }] } });
    for (let i = 1; i <= 20; i++) {
      save({ materials: { upsert: [{ id: 'a', quantity: 0.1 + i * 0.2 }, { id: 'b', quantity: Math.max(0, 10 - i) }] } }, { reason: 'produccion' });
    }
    expect(database.stockMismatches(db)).toEqual([]);
  });

  it('al traer datos de ficheros, el historial empieza con la cantidad de cada material', () => {
    save({ materials: { upsert: [{ id: 'viejo', quantity: 5 }] } });
    database.replaceData(db, { collections: { materials: [{ id: 'resina', name: 'Resina', quantity: 300 }, { id: 'aros', quantity: 0 }] } }, { now: at });
    expect(database.stockMovements(db, 'viejo')).toEqual([]);
    expect(database.stockMovements(db, 'resina')).toMatchObject([{ reason: 'inicial', delta: 300, quantity: 300, date: at.toISOString() }]);
    expect(database.stockMismatches(db)).toEqual([]);
  });
});

describe('sustituir los datos', () => {
  it('vacía las listas indicadas que no vienen y conserva las demás', () => {
    save({ sales: { upsert: [{ id: 'v' }] }, settings: { upsert: [{ id: 'ajustes', pricing: { markup: 2 } }] } });
    database.replaceData(db, { collections: { materials: [{ id: 'm' }] } }, { collections: ['materials', 'sales'] });
    expect(database.readCollection(db, 'materials')).toEqual([{ id: 'm' }]);
    expect(database.readCollection(db, 'sales')).toEqual([]);
    expect(database.readCollection(db, 'settings')).toEqual([{ id: 'ajustes', pricing: { markup: 2 } }]);
  });

  it('no pierde registros sin id o con el id repetido: les da uno nuevo', () => {
    const { renamedIds } = database.replaceData(db, { collections: { clients: [{ id: 'c', name: 'A' }, { id: 'c', name: 'B' }, { name: 'C' }] } });
    const clients = database.readCollection(db, 'clients');
    expect(clients.map((c: any) => c.name)).toEqual(['A', 'B', 'C']);
    expect(new Set(clients.map((c: any) => c.id)).size).toBe(3);
    expect(renamedIds).toHaveLength(2);
  });
});

describe('copias de la base de datos', () => {
  it('copia todo (datos, bloqueos y movimientos) y se puede leer sin tocarla', () => {
    save({ materials: { upsert: [{ id: 'm', quantity: 7 }] }, settings: { upsert: [{ id: 'ajustes' }] } });
    const copy = path.join(tmp, 'copia.db');
    database.backupTo(db, copy);

    const snapshot = database.readSnapshot(copy);
    expect(snapshot.collections.materials).toEqual([{ id: 'm', quantity: 7 }]);
    expect(snapshot.collections.settings).toEqual([{ id: 'ajustes' }]);
    expect(snapshot.movements).toHaveLength(1);
  });

  it('al restaurar una copia de la base de datos se recuperan también sus movimientos', () => {
    save({ materials: { upsert: [{ id: 'm', quantity: 7 }] } });
    const copy = path.join(tmp, 'copia.db');
    database.backupTo(db, copy);
    save({ materials: { upsert: [{ id: 'm', quantity: 1 }] } });

    database.replaceData(db, database.readSnapshot(copy));

    expect(database.readCollection(db, 'materials')).toEqual([{ id: 'm', quantity: 7 }]);
    expect(database.stockMovements(db, 'm').map((m: any) => m.quantity)).toEqual([7]);
  });

  it('una copia dañada no se puede leer', () => {
    const copy = path.join(tmp, 'copia.db');
    fs.writeFileSync(copy, 'esto no es una base de datos');
    expect(() => database.readSnapshot(copy)).toThrow();
  });
});
