// @ts-check
/**
 * Base de datos SQLite de la app (proceso principal), con el módulo `node:sqlite` que trae Node.
 *
 * Node puro, sin Electron, para poder probarlo con Vitest.
 * Decisión: docs/decisiones/0007-sqlite-como-almacen-de-documentos.md
 *
 * - Una tabla por lista (`materials`, `products`...) con una fila por registro: `id` y el registro entero en JSON.
 * - `stock_movements`: cada cambio en la cantidad de un material, con su motivo. Se rellena aquí, al guardar,
 *   así que la suma de los movimientos de un material siempre es su cantidad.
 * - `blocked_collections`: listas que no se pudieron leer al traerlas de los ficheros antiguos. No se pueden
 *   leer ni guardar hasta que se restaure una copia o se vuelvan a traer los datos, y su contenido original se guarda aquí.
 */
const { DatabaseSync } = require('node:sqlite');
const crypto = require('crypto');

/** Listas que se guardan. */
const COLLECTION_NAMES = Object.freeze(['materials', 'categories', 'purchases', 'tools', 'orders', 'products', 'clients', 'sales', 'settings']);

/**
 * Listas que la versión antigua no tenía (los ajustes). No cuentan como «hay datos» y
 * traer los datos antiguos no las borra.
 */
const APP_ONLY_COLLECTIONS = new Set(['settings']);

/** Por qué cambia la cantidad de un material. */
const STOCK_REASONS = Object.freeze(['inicial', 'alta', 'ajuste', 'compra', 'compra-borrada', 'produccion', 'encargo']);

const SCHEMA_VERSION = 1;
const QUANTITY_DECIMALS = 6;

class DataReadError extends Error {
	/**
	 * @param {string} collection
	 * @param {string} reason
	 */
	constructor(collection, reason) {
		super(reason);
		this.name = 'DataReadError';
		this.code = 'DATA_READ_ERROR';
		this.collection = collection;
	}
}

/**
 * Abre (o crea) la base de datos y la pone al día.
 * @param {string} file
 * @param {{ readOnly?: boolean }} [options]
 * @returns {DatabaseSync}
 */
function openDatabase(file, { readOnly = false } = {}) {
	const db = new DatabaseSync(file, { readOnly, timeout: 5000 });
	try {
		if (!readOnly) {
			db.exec('PRAGMA synchronous = FULL');
			migrate(db);
		}
		return db;
	} catch (error) {
		db.close();
		throw error;
	}
}

/** @param {DatabaseSync} db */
function schemaVersion(db) {
	return Number(/** @type {any} */ (db.prepare('PRAGMA user_version').get()).user_version);
}

/** @param {DatabaseSync} db */
function migrate(db) {
	const version = schemaVersion(db);
	if (version > SCHEMA_VERSION) {
		throw new Error('Estos datos son de una versión más nueva de la app. Instala la última versión para abrirlos.');
	}
	if (version < 1) {
		transaction(db, () => {
			db.exec('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)');
			for (const collection of COLLECTION_NAMES) {
				db.exec(`CREATE TABLE IF NOT EXISTS "${collection}" (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL CHECK (json_valid(data)))`);
			}
			db.exec(`CREATE TABLE IF NOT EXISTS blocked_collections (
				collection TEXT PRIMARY KEY NOT NULL,
				reason TEXT NOT NULL,
				original TEXT
			)`);
			db.exec(`CREATE TABLE IF NOT EXISTS stock_movements (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				date TEXT NOT NULL,
				material_id TEXT NOT NULL,
				material_name TEXT NOT NULL DEFAULT '',
				delta REAL NOT NULL,
				quantity REAL NOT NULL,
				reason TEXT NOT NULL,
				ref_collection TEXT,
				ref_id TEXT,
				ref_label TEXT
			)`);
			db.exec('CREATE INDEX IF NOT EXISTS stock_movements_by_material ON stock_movements (material_id, id)');
			db.exec('PRAGMA user_version = 1');
		});
	}
	// Cada cambio de esquema nuevo va en su propio paso (`if (version < 2) {...}`) y sube SCHEMA_VERSION:
	// las bases de datos que ya existen no pasan por los pasos anteriores.
}

/**
 * Ejecuta `work` dentro de una transacción: o se guarda todo o no se guarda nada.
 * @template T
 * @param {DatabaseSync} db
 * @param {() => T} work
 * @returns {T}
 */
function transaction(db, work) {
	db.exec('BEGIN IMMEDIATE');
	try {
		const result = work();
		db.exec('COMMIT');
		return result;
	} catch (error) {
		try { db.exec('ROLLBACK'); } catch { /* la transacción ya no estaba abierta */ }
		throw error;
	}
}

/** @param {string} collection */
function assertCollection(collection) {
	if (!COLLECTION_NAMES.includes(collection)) {
		throw new Error(`Colección desconocida: ${collection}`);
	}
}

/**
 * @param {DatabaseSync} db
 * @param {string} collection
 * @returns {{ collection: string, reason: string, original: string | null } | undefined}
 */
function blockedCollection(db, collection) {
	return /** @type {any} */ (db.prepare('SELECT collection, reason, original FROM blocked_collections WHERE collection = ?').get(collection));
}

/**
 * Lee una lista entera, en el orden en que se crearon los registros.
 * Si la lista está bloqueada lanza `DataReadError` (nunca devuelve `[]` en ese caso).
 * @param {DatabaseSync} db
 * @param {string} collection
 * @returns {any[]}
 */
function readCollection(db, collection) {
	assertCollection(collection);
	const blocked = blockedCollection(db, collection);
	if (blocked) {
		throw new DataReadError(collection, blocked.reason);
	}
	return db.prepare(`SELECT data FROM "${collection}" ORDER BY rowid`).all()
		.map((row) => JSON.parse(String(/** @type {any} */ (row).data)));
}

/**
 * ¿Hay algún dato del taller? (Los ajustes no cuentan.)
 * @param {DatabaseSync} db
 */
function hasData(db) {
	const dataCollections = COLLECTION_NAMES.filter((collection) => !APP_ONLY_COLLECTIONS.has(collection));
	return dataCollections.some((collection) => !!db.prepare(`SELECT 1 FROM "${collection}" LIMIT 1`).get())
		|| !!db.prepare('SELECT 1 FROM blocked_collections LIMIT 1').get();
}

/**
 * @param {DatabaseSync} db
 * @param {string} key
 * @returns {string | undefined}
 */
function getMeta(db, key) {
	const row = /** @type {any} */ (db.prepare('SELECT value FROM meta WHERE key = ?').get(key));
	return row ? String(row.value) : undefined;
}

/**
 * @param {DatabaseSync} db
 * @param {string} key
 * @param {string} value
 */
function setMeta(db, key, value) {
	db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').run(key, value);
}

/**
 * ¿Ha tenido datos alguna vez? Sirve para no volver a traer los datos antiguos si se borra todo a propósito.
 * @param {DatabaseSync} db
 */
function hasEverHadData(db) {
	return getMeta(db, 'firstDataAt') !== undefined || hasData(db);
}

/**
 * @typedef {{ upsert?: any[], delete?: string[] }} CollectionChanges
 * @typedef {{ collection?: string, id?: string, label?: string }} ChangeRef
 * @typedef {{ reason?: string, ref?: ChangeRef, collections: Record<string, CollectionChanges> }} ChangeSet
 */

/**
 * Guarda un lote de cambios en una sola transacción.
 *
 * Cada registro de `upsert` se guarda entero (se crea o se sustituye); cada id de `delete` se borra.
 * Si cambia la cantidad de un material, se apunta un movimiento de almacén con el motivo del lote
 * (`alta` si el material es nuevo; `ajuste` si el lote no dice otra cosa).
 * @param {DatabaseSync} db
 * @param {ChangeSet} changeSet
 * @param {{ now?: Date }} [options]
 * @returns {{ upserted: number, deleted: number, movements: number }}
 */
function applyChanges(db, changeSet, { now = new Date() } = {}) {
	const { reason, ref, collections } = validateChangeSet(changeSet);
	const date = now.toISOString();
	return transaction(db, () => {
		let upserted = 0;
		let deleted = 0;
		let movements = 0;
		for (const [collection, changes] of Object.entries(collections)) {
			const blocked = blockedCollection(db, collection);
			if (blocked) {
				throw new Error(`No se guarda ${collection} porque no se pudo leer (${blocked.reason}).`);
			}
			const select = db.prepare(`SELECT data FROM "${collection}" WHERE id = ?`);
			const upsert = db.prepare(`INSERT INTO "${collection}" (id, data) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data`);
			const remove = db.prepare(`DELETE FROM "${collection}" WHERE id = ?`);
			for (const id of changes.delete ?? []) {
				deleted += Number(remove.run(id).changes);
			}
			for (const item of changes.upsert ?? []) {
				const data = JSON.stringify(item);
				const previousRow = /** @type {any} */ (select.get(item.id));
				const previous = previousRow ? String(previousRow.data) : undefined;
				if (previous === data) continue;
				upsert.run(item.id, data);
				upserted++;
				if (collection === 'materials') {
					const before = previous === undefined ? 0 : quantityOf(JSON.parse(previous));
					const after = quantityOf(item);
					const delta = roundQuantity(after - before);
					if (delta !== 0) {
						insertMovement(db, {
							date,
							materialId: item.id,
							materialName: typeof item.name === 'string' ? item.name : '',
							delta,
							quantity: after,
							reason: previous === undefined ? 'alta' : reason ?? 'ajuste',
							ref,
						});
						movements++;
					}
				}
			}
		}
		if (upserted > 0 && getMeta(db, 'firstDataAt') === undefined) {
			setMeta(db, 'firstDataAt', date);
		}
		return { upserted, deleted, movements };
	});
}

/**
 * @param {unknown} changeSet
 * @returns {ChangeSet}
 */
function validateChangeSet(changeSet) {
	if (!changeSet || typeof changeSet !== 'object') {
		throw new Error('Cambios no válidos');
	}
	const { reason, ref, collections } = /** @type {ChangeSet} */ (changeSet);
	if (reason !== undefined && !STOCK_REASONS.includes(reason)) {
		throw new Error(`Motivo desconocido: ${reason}`);
	}
	if (!collections || typeof collections !== 'object') {
		throw new Error('Cambios no válidos: faltan las listas');
	}
	for (const [collection, changes] of Object.entries(collections)) {
		assertCollection(collection);
		for (const item of changes?.upsert ?? []) {
			if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id) {
				throw new Error(`Registro sin id en ${collection}`);
			}
		}
		for (const id of changes?.delete ?? []) {
			if (typeof id !== 'string' || !id) {
				throw new Error(`Id no válido al borrar en ${collection}`);
			}
		}
	}
	return { reason, ref: ref && typeof ref === 'object' ? ref : undefined, collections };
}

/** @param {any} item */
function quantityOf(item) {
	const quantity = Number(item?.quantity);
	return Number.isFinite(quantity) ? quantity : 0;
}

/** @param {number} value */
function roundQuantity(value) {
	return Number(value.toFixed(QUANTITY_DECIMALS));
}

/**
 * @param {DatabaseSync} db
 * @param {{ date: string, materialId: string, materialName: string, delta: number, quantity: number, reason: string, ref?: ChangeRef }} movement
 */
function insertMovement(db, movement) {
	db.prepare(`INSERT INTO stock_movements (date, material_id, material_name, delta, quantity, reason, ref_collection, ref_id, ref_label)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
		movement.date,
		movement.materialId,
		movement.materialName,
		movement.delta,
		movement.quantity,
		movement.reason,
		stringOrNull(movement.ref?.collection),
		stringOrNull(movement.ref?.id),
		stringOrNull(movement.ref?.label),
	);
}

/** @param {unknown} value */
function stringOrNull(value) {
	return typeof value === 'string' && value ? value : null;
}

/**
 * @typedef {{ id: number, date: string, materialId: string, materialName: string, delta: number, quantity: number,
 *   reason: string, refCollection: string | null, refId: string | null, refLabel: string | null }} StockMovement
 * @typedef {{ collection: string, reason: string, original?: string | null }} BlockedCollection
 * @typedef {{ collections: Record<string, any[]>, blocked?: BlockedCollection[], movements?: StockMovement[] }} Snapshot
 */

/**
 * Sustituye por completo el contenido de unas listas (al traer datos antiguos o restaurar una copia), en una sola transacción.
 *
 * Las listas de `collections` que no estén en `snapshot` quedan vacías. Si el `snapshot` trae movimientos de almacén
 * (una copia de la base de datos), se restauran; si no (datos en ficheros), el historial empieza de nuevo con la
 * cantidad actual de cada material como movimiento «inicial».
 * @param {DatabaseSync} db
 * @param {Snapshot} snapshot
 * @param {{ collections?: readonly string[], now?: Date }} [options]
 * @returns {{ counts: Record<string, number>, renamedIds: { collection: string, from: string, to: string }[] }}
 */
function replaceData(db, snapshot, { collections = COLLECTION_NAMES, now = new Date() } = {}) {
	collections.forEach(assertCollection);
	const date = now.toISOString();
	return transaction(db, () => {
		/** @type {Record<string, number>} */
		const counts = {};
		/** @type {{ collection: string, from: string, to: string }[]} */
		const renamedIds = [];
		for (const collection of collections) {
			db.exec(`DELETE FROM "${collection}"`);
			db.prepare('DELETE FROM blocked_collections WHERE collection = ?').run(collection);
			const insert = db.prepare(`INSERT INTO "${collection}" (id, data) VALUES (?, ?)`);
			const seen = new Set();
			counts[collection] = 0;
			for (const original of snapshot.collections[collection] ?? []) {
				if (!original || typeof original !== 'object' || Array.isArray(original)) continue;
				const item = { ...original };
				// Un registro sin id o con un id repetido no se pierde: recibe uno nuevo.
				if (typeof item.id !== 'string' || !item.id || seen.has(item.id)) {
					const to = crypto.randomUUID();
					renamedIds.push({ collection, from: String(item.id ?? ''), to });
					item.id = to;
				}
				seen.add(item.id);
				insert.run(item.id, JSON.stringify(item));
				counts[collection]++;
			}
		}
		for (const blocked of snapshot.blocked ?? []) {
			if (!collections.includes(blocked.collection)) continue;
			db.prepare('INSERT INTO blocked_collections (collection, reason, original) VALUES (?, ?, ?)')
				.run(blocked.collection, blocked.reason, blocked.original ?? null);
		}
		if (snapshot.movements) {
			db.exec('DELETE FROM stock_movements');
			const insert = db.prepare(`INSERT INTO stock_movements (id, date, material_id, material_name, delta, quantity, reason, ref_collection, ref_id, ref_label)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
			for (const m of snapshot.movements) {
				insert.run(m.id, m.date, m.materialId, m.materialName, m.delta, m.quantity, m.reason, m.refCollection, m.refId, m.refLabel);
			}
		} else if (collections.includes('materials')) {
			db.exec('DELETE FROM stock_movements');
			for (const row of db.prepare('SELECT data FROM materials ORDER BY rowid').all()) {
				const material = JSON.parse(String(/** @type {any} */ (row).data));
				const quantity = quantityOf(material);
				if (quantity !== 0) {
					insertMovement(db, {
						date,
						materialId: material.id,
						materialName: typeof material.name === 'string' ? material.name : '',
						delta: quantity,
						quantity,
						reason: 'inicial',
					});
				}
			}
		}
		if (hasData(db) && getMeta(db, 'firstDataAt') === undefined) {
			setMeta(db, 'firstDataAt', date);
		}
		return { counts, renamedIds };
	});
}

/**
 * Lee entera una base de datos (una copia de seguridad) sin modificarla. Antes comprueba que no está dañada.
 * @param {string} file
 * @returns {Snapshot}
 */
function readSnapshot(file) {
	const db = openDatabase(file, { readOnly: true });
	try {
		const check = /** @type {any} */ (db.prepare('PRAGMA integrity_check').get());
		if (!check || Object.values(check)[0] !== 'ok') {
			throw new Error('la base de datos está dañada');
		}
		if (schemaVersion(db) > SCHEMA_VERSION) {
			throw new Error('es de una versión más nueva de la app');
		}
		/** @type {Record<string, any[]>} */
		const collections = {};
		for (const collection of COLLECTION_NAMES) {
			collections[collection] = db.prepare(`SELECT data FROM "${collection}" ORDER BY rowid`).all()
				.map((row) => JSON.parse(String(/** @type {any} */ (row).data)));
		}
		const blocked = db.prepare('SELECT collection, reason, original FROM blocked_collections').all()
			.map((row) => /** @type {BlockedCollection} */ ({ ...row }));
		const movements = db.prepare('SELECT * FROM stock_movements ORDER BY id').all().map(toMovement);
		return { collections, blocked, movements };
	} finally {
		db.close();
	}
}

/**
 * Copia la base de datos entera, compacta y coherente, a un fichero nuevo.
 * @param {DatabaseSync} db
 * @param {string} file no debe existir
 */
function backupTo(db, file) {
	db.prepare('VACUUM INTO ?').run(file);
}

/**
 * Movimientos de almacén de un material, del más reciente al más antiguo.
 * @param {DatabaseSync} db
 * @param {string} materialId
 * @param {{ limit?: number }} [options]
 * @returns {StockMovement[]}
 */
function stockMovements(db, materialId, { limit = 100 } = {}) {
	return db.prepare('SELECT * FROM stock_movements WHERE material_id = ? ORDER BY id DESC LIMIT ?')
		.all(String(materialId), Math.max(1, Math.min(1000, Number(limit) || 100)))
		.map(toMovement);
}

/** @param {any} row @returns {StockMovement} */
function toMovement(row) {
	return {
		id: Number(row.id),
		date: String(row.date),
		materialId: String(row.material_id),
		materialName: String(row.material_name),
		delta: Number(row.delta),
		quantity: Number(row.quantity),
		reason: String(row.reason),
		refCollection: row.ref_collection ?? null,
		refId: row.ref_id ?? null,
		refLabel: row.ref_label ?? null,
	};
}

/**
 * Materiales cuya cantidad no coincide con la suma de sus movimientos (no debería haber ninguno).
 * @param {DatabaseSync} db
 * @returns {{ materialId: string, quantity: number, fromMovements: number }[]}
 */
function stockMismatches(db) {
	const sums = new Map(db.prepare('SELECT material_id, SUM(delta) AS total FROM stock_movements GROUP BY material_id').all()
		.map((row) => [String(/** @type {any} */ (row).material_id), Number(/** @type {any} */ (row).total)]));
	return readCollection(db, 'materials')
		.map((material) => ({ materialId: material.id, quantity: quantityOf(material), fromMovements: roundQuantity(sums.get(material.id) ?? 0) }))
		.filter(({ quantity, fromMovements }) => roundQuantity(quantity) !== fromMovements);
}

module.exports = {
	COLLECTION_NAMES,
	APP_ONLY_COLLECTIONS,
	STOCK_REASONS,
	SCHEMA_VERSION,
	DataReadError,
	openDatabase,
	readCollection,
	hasData,
	hasEverHadData,
	getMeta,
	applyChanges,
	replaceData,
	readSnapshot,
	backupTo,
	stockMovements,
	stockMismatches,
};
