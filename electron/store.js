// @ts-check
/**
 * Los datos de la app vistos desde el proceso principal: la base de datos más sus carpetas
 * (fotos, copias de seguridad y datos de versiones anteriores). `main.js` solo habla con esto.
 *
 * Node puro, sin Electron, para poder probarlo con Vitest.
 */
const fs = require('fs');
const path = require('path');
const storage = require('./storage');
const database = require('./database');

const ALL_COLLECTIONS = database.COLLECTION_NAMES;
/** Al traer datos de la versión antigua no se tocan los ajustes, que esa versión no tenía. */
const DATA_COLLECTIONS = ALL_COLLECTIONS.filter((collection) => !database.APP_ONLY_COLLECTIONS.has(collection));

/**
 * @typedef {import('./storage').StoragePaths} StoragePaths
 * @typedef {import('./storage').BackupInfo} BackupInfo
 * @typedef {{ kind: 'json' | 'legacy', from: string, collections: string[], images: number, skipped: string[],
 *   renamedIds: { collection: string, from: string, to: string }[] }} MigrationReport
 * @typedef {{ migration?: MigrationReport, autoBackup?: BackupInfo, errors: string[] }} StartupReport
 */

class Store {
	/** @param {StoragePaths} paths */
	constructor(paths) {
		this.paths = paths;
		/** @type {import('node:sqlite').DatabaseSync | undefined} */
		this.db = undefined;
	}

	/** Crea las carpetas y abre la base de datos (la crea si no existe). */
	open() {
		storage.ensureDirs(this.paths);
		this.db = database.openDatabase(this.paths.database);
		return this;
	}

	close() {
		this.db?.close();
		this.db = undefined;
	}

	/** @returns {import('node:sqlite').DatabaseSync} */
	get database() {
		if (!this.db) {
			throw new Error('La base de datos no está abierta');
		}
		return this.db;
	}

	/**
	 * Al arrancar: si la base de datos nunca ha tenido datos, trae los de la versión anterior.
	 * Primero los ficheros JSON de `datos/` (la versión con ficheros), que pasan a `datos/version-anterior/`;
	 * si con eso no hay datos, la carpeta `data` de la versión antigua más reciente de `legacyCandidates`.
	 * Después hace la copia de seguridad automática.
	 * @param {{ legacyCandidates?: () => string[], now?: Date }} [options]
	 * @returns {StartupReport}
	 */
	start({ legacyCandidates = () => [], now = new Date() } = {}) {
		/** @type {StartupReport} */
		const report = { errors: [] };
		if (!database.hasEverHadData(this.database)) {
			try {
				if (hasJsonFiles(this.paths.data)) {
					report.migration = this.importJsonFolder(this.paths.data, { kind: 'json', collections: ALL_COLLECTIONS, now });
					storage.moveJsonToPreviousVersion(this.paths);
				}
				if (!database.hasData(this.database)) {
					const legacy = storage.findLegacyDataDir(legacyCandidates(), this.paths);
					if (legacy) {
						report.migration = this.importJsonFolder(legacy, { kind: 'legacy', collections: DATA_COLLECTIONS, now });
						storage.writeLegacyReadme(legacy, this.paths);
					}
				}
			} catch (error) {
				report.errors.push(`No se han podido traer los datos de la versión anterior: ${messageOf(error)}`);
			}
		}
		try {
			report.autoBackup = this.createBackup({ reason: 'auto', now });
		} catch (error) {
			report.errors.push(`No se ha podido hacer la copia de seguridad automática: ${messageOf(error)}`);
		}
		return report;
	}

	// ---------------------------------------------------------------- Datos

	/**
	 * @param {string} collection
	 * @returns {any[]}
	 */
	load(collection) {
		return database.readCollection(this.database, collection);
	}

	/**
	 * @param {import('./database').ChangeSet} changeSet
	 * @param {{ now?: Date }} [options]
	 */
	saveChanges(changeSet, options) {
		return database.applyChanges(this.database, changeSet, options);
	}

	hasData() {
		return database.hasData(this.database);
	}

	/**
	 * Las fotos que se guardan con su ruta completa: de versiones anteriores, cuando la foto no estaba en la
	 * carpeta de fotos al traer los datos (ver `normalizeImagePaths`). Antes de quitar la versión antigua se
	 * comprueba que ninguna esté en su carpeta. Lanza DataReadError si alguna lista no se puede leer.
	 * @returns {string[]}
	 */
	externalImages() {
		/** @type {string[]} */
		const found = [];
		/** @param {any} item */
		const visit = (item) => {
			if (!item || typeof item !== 'object') return;
			if (typeof item.image === 'string' && item.image && !storage.isImageName(item.image)) found.push(item.image);
			if (Array.isArray(item.variants)) item.variants.forEach(visit);
		};
		for (const collection of DATA_COLLECTIONS) this.load(collection).forEach(visit);
		return found;
	}

	/**
	 * @param {string} materialId
	 * @param {{ limit?: number }} [options]
	 */
	stockMovements(materialId, options) {
		return database.stockMovements(this.database, materialId, options);
	}

	// ---------------------------------------------------------------- Copias de seguridad

	/**
	 * Copia la base de datos entera a una carpeta nueva de `copias/` (sin las fotos).
	 * Las copias que se hacen solas se van borrando: se guardan las últimas `keep` de su tipo (`storage.KEEP_BACKUPS`).
	 * @param {{ reason?: string, now?: Date, keep?: number }} [options]
	 * @returns {BackupInfo | undefined} undefined si no hay datos que copiar
	 */
	createBackup({ reason = 'manual', now = new Date(), keep = storage.KEEP_BACKUPS[reason] } = {}) {
		if (!this.hasData()) {
			return undefined;
		}
		const { id, dir } = storage.newBackupDir(this.paths, reason, now);
		try {
			database.backupTo(this.database, path.join(dir, storage.DATABASE_FILE));
		} catch (error) {
			fs.rmSync(dir, { recursive: true, force: true });
			throw error;
		}
		if (keep !== undefined) {
			storage.pruneBackups(this.paths, reason, keep);
		}
		return storage.listBackups(this.paths).find((backup) => backup.id === id);
	}

	listBackups() {
		return storage.listBackups(this.paths);
	}

	/**
	 * Restaura una copia (de esta versión o de las versiones con ficheros JSON).
	 * Antes comprueba que no está dañada y guarda el estado actual como copia «antes-de-restaurar».
	 * @param {string} id
	 * @returns {{ restored: string, safetyBackup: BackupInfo | undefined }}
	 */
	restoreBackup(id) {
		const backup = this.listBackups().find((b) => b.id === id);
		if (!backup) {
			throw new Error(`No existe la copia ${id}`);
		}
		const dir = path.join(this.paths.backups, id);
		/** @type {import('./database').Snapshot} */
		let snapshot;
		if (backup.files.includes(storage.DATABASE_FILE)) {
			try {
				snapshot = database.readSnapshot(path.join(dir, storage.DATABASE_FILE));
			} catch (error) {
				throw new Error(`La copia ${id} está dañada: ${messageOf(error)}`);
			}
		} else {
			const json = storage.readJsonFolder(dir);
			if (json.unreadable.length > 0) {
				throw new Error(`La copia ${id} tiene ${json.unreadable[0].file} dañado`);
			}
			Object.values(json.collections).forEach((items) => storage.normalizeImagePaths(items, this.paths));
			snapshot = { collections: json.collections };
		}
		const safetyBackup = this.createBackup({ reason: 'antes-de-restaurar' });
		database.replaceData(this.database, snapshot, { collections: ALL_COLLECTIONS });
		return { restored: id, safetyBackup };
	}

	/**
	 * Copia todos los datos con las fotos dentro de `targetDir` (por ejemplo, un pendrive).
	 * @param {string} targetDir
	 * @param {Date} [now]
	 * @returns {string} carpeta creada
	 */
	exportData(targetDir, now = new Date()) {
		const dest = path.join(targetDir, `${storage.APP_FOLDER_NAME} - copia ${storage.formatTimestamp(now)}`);
		if (fs.existsSync(dest)) {
			throw new Error(`Ya existe la carpeta ${dest}`);
		}
		fs.mkdirSync(dest, { recursive: true });
		database.backupTo(this.database, path.join(dest, storage.DATABASE_FILE));
		fs.cpSync(this.paths.images, path.join(dest, 'imagenes'), { recursive: true });
		return dest;
	}

	/**
	 * Trae a mano los datos de una carpeta de la versión antigua (la carpeta `data` o la del programa),
	 * sustituyendo los actuales salvo los ajustes. Antes hace una copia «antes-de-importar».
	 * @param {string} folder
	 * @returns {{ notFound: true, folder: string } | { report: MigrationReport, safetyBackup: BackupInfo | undefined }}
	 */
	importFolder(folder) {
		const legacyDir = storage.resolveLegacyDataDir(folder);
		if (!legacyDir) {
			return { notFound: true, folder };
		}
		const safetyBackup = this.createBackup({ reason: 'antes-de-importar' });
		const report = this.importJsonFolder(legacyDir, { kind: 'legacy', collections: DATA_COLLECTIONS });
		storage.writeLegacyReadme(legacyDir, this.paths);
		return { report, safetyBackup };
	}

	/**
	 * @param {string} dir
	 * @param {{ kind: 'json' | 'legacy', collections: readonly string[], now?: Date }} options
	 * @returns {MigrationReport}
	 */
	importJsonFolder(dir, { kind, collections, now }) {
		const images = storage.copyImages(dir, this.paths);
		const json = storage.readJsonFolder(dir);
		Object.values(json.collections).forEach((items) => storage.normalizeImagePaths(items, this.paths));
		const { renamedIds } = database.replaceData(this.database, {
			collections: json.collections,
			blocked: json.unreadable.map(({ collection, reason, original }) => ({ collection, reason, original })),
		}, { collections, now });
		return {
			kind,
			from: dir,
			collections: Object.keys(json.collections).filter((collection) => collections.includes(collection)),
			images,
			skipped: json.unreadable.filter(({ collection }) => collections.includes(collection)).map(({ file }) => file),
			renamedIds,
		};
	}
}

/** @param {string} dir */
function hasJsonFiles(dir) {
	return Object.values(storage.COLLECTIONS).some((file) => fs.existsSync(path.join(dir, file)));
}

/** @param {unknown} error */
function messageOf(error) {
	return error instanceof Error ? error.message : String(error);
}

module.exports = { Store, ALL_COLLECTIONS, DATA_COLLECTIONS };
