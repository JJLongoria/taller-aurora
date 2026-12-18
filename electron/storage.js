// @ts-check
/**
 * Almacenamiento de datos de la app (proceso principal).
 *
 * Node puro, sin Electron, para poder probarlo con Vitest.
 * Decisiones: docs/decisiones/0005-carpeta-de-datos.md
 */
const fs = require('fs');
const path = require('path');

/** Colecciones persistidas: nombre lógico → fichero dentro de `datos/`. */
const COLLECTIONS = Object.freeze({
	materials: 'materials.json',
	categories: 'categories.json',
	purchases: 'purchases.json',
	tools: 'tools.json',
	orders: 'orders.json',
	products: 'products.json',
	clients: 'clients.json',
	sales: 'sales.json',
	settings: 'settings.json',
});

/**
 * Listas que la versión antigua no tenía (los ajustes). No cuentan como «hay datos» y
 * traer los datos antiguos no las borra.
 */
const APP_ONLY_COLLECTIONS = new Set(['settings']);
const DATA_FILES = Object.entries(COLLECTIONS)
	.filter(([collection]) => !APP_ONLY_COLLECTIONS.has(collection))
	.map(([, file]) => file);

const APP_FOLDER_NAME = 'El Taller de Aurora';
const DATA_FOLDER = 'datos';
const IMAGES_FOLDER = 'imagenes';
const BACKUPS_FOLDER = 'copias';
const LEGACY_IMAGES_FOLDER = 'images';
const LEGACY_README = 'LEEME - los datos se han movido.txt';
const DEFAULT_KEEP_AUTO_BACKUPS = 30;
const BACKUP_REASONS = Object.freeze(['auto', 'manual', 'antes-de-restaurar', 'antes-de-importar']);
/** Carpetas que no merece la pena recorrer al buscar datos antiguos. */
const SKIP_WHEN_SEARCHING = new Set(['node_modules', 'appdata', 'windows', '$recycle.bin', 'program files', 'program files (x86)', 'programdata']);

class DataReadError extends Error {
	/**
	 * @param {string} collection
	 * @param {string} file
	 * @param {unknown} cause
	 */
	constructor(collection, file, cause) {
		super(`No se ha podido leer ${file}: ${cause instanceof Error ? cause.message : String(cause)}`);
		this.name = 'DataReadError';
		this.code = 'DATA_READ_ERROR';
		this.collection = collection;
		this.file = file;
	}
}

/**
 * Decide la carpeta raíz de los datos.
 * @param {{ env?: Record<string, string | undefined>, isPackaged: boolean, documentsDir: string, appDir: string }} options
 * @returns {string}
 */
function resolveRoot({ env = {}, isPackaged, documentsDir, appDir }) {
	if (env['TALLER_DATA_DIR']) {
		return path.resolve(env['TALLER_DATA_DIR']);
	}
	if (isPackaged) {
		return path.join(documentsDir, APP_FOLDER_NAME);
	}
	return path.join(appDir, '.dev-data');
}

/**
 * @param {string} root
 */
function getPaths(root) {
	const data = path.join(root, DATA_FOLDER);
	return {
		root,
		data,
		images: path.join(data, IMAGES_FOLDER),
		backups: path.join(root, BACKUPS_FOLDER),
	};
}

/** @typedef {ReturnType<typeof getPaths>} StoragePaths */

/**
 * @param {StoragePaths} paths
 */
function ensureDirs(paths) {
	for (const dir of [paths.root, paths.data, paths.images, paths.backups]) {
		fs.mkdirSync(dir, { recursive: true });
	}
}

/**
 * @param {string} collection
 * @returns {string}
 */
function fileOf(collection) {
	const file = COLLECTIONS[/** @type {keyof typeof COLLECTIONS} */ (collection)];
	if (!file) {
		throw new Error(`Colección desconocida: ${collection}`);
	}
	return file;
}

/**
 * Lee una colección. Si el fichero no existe devuelve `[]`.
 * Si existe pero no se puede leer o no es una lista, lanza `DataReadError`
 * (nunca devuelve `[]` en ese caso, para que nadie lo sobrescriba con datos vacíos).
 * @param {StoragePaths} paths
 * @param {string} collection
 * @returns {any[]}
 */
function readCollection(paths, collection) {
	const file = fileOf(collection);
	const fullPath = path.join(paths.data, file);
	if (!fs.existsSync(fullPath)) {
		return [];
	}
	try {
		const raw = fs.readFileSync(fullPath, 'utf8').replace(/^\uFEFF/, '');
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) {
			throw new Error('el contenido no es una lista');
		}
		return parsed;
	} catch (error) {
		throw new DataReadError(collection, file, error);
	}
}

/**
 * Escribe un fichero de forma atómica: primero en un temporal y luego lo renombra.
 * Un corte a mitad deja el fichero anterior intacto.
 * @param {string} fullPath
 * @param {string} content
 */
function writeFileAtomic(fullPath, content) {
	const tmpPath = `${fullPath}.${process.pid}.tmp`;
	const fd = fs.openSync(tmpPath, 'w');
	try {
		fs.writeFileSync(fd, content, 'utf8');
		fs.fsyncSync(fd);
	} finally {
		fs.closeSync(fd);
	}
	renameWithRetry(tmpPath, fullPath);
}

/**
 * En Windows el antivirus o el indexador pueden bloquear un instante el fichero destino.
 * @param {string} from
 * @param {string} to
 */
function renameWithRetry(from, to) {
	const attempts = 10;
	for (let i = 1; ; i++) {
		try {
			fs.renameSync(from, to);
			return;
		} catch (error) {
			const code = /** @type {NodeJS.ErrnoException} */ (error).code;
			if (i >= attempts || (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES')) {
				try { fs.unlinkSync(from); } catch { /* ya no existe */ }
				throw error;
			}
			sleepSync(25 * i);
		}
	}
}

/** @param {number} ms */
function sleepSync(ms) {
	Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * @param {StoragePaths} paths
 * @param {string} collection
 * @param {unknown} value
 */
function writeCollection(paths, collection, value) {
	if (!Array.isArray(value)) {
		throw new Error(`Se esperaba una lista para ${collection}`);
	}
	fs.mkdirSync(paths.data, { recursive: true });
	writeFileAtomic(path.join(paths.data, fileOf(collection)), JSON.stringify(value, null, 2));
}

/**
 * @param {string} dir
 * @returns {boolean} true si la carpeta contiene al menos un fichero de colección
 */
function containsCollections(dir) {
	return DATA_FILES.some((file) => fs.existsSync(path.join(dir, file)));
}

/**
 * @param {StoragePaths} paths
 */
function hasData(paths) {
	return containsCollections(paths.data);
}

/**
 * De entre las carpetas candidatas, devuelve la que tiene datos antiguos más recientes.
 * @param {string[]} candidates
 * @param {StoragePaths} [exclude] carpeta actual, para no migrar de sí misma
 * @returns {string | undefined}
 */
function findLegacyDataDir(candidates, exclude) {
	let best;
	let bestTime = -1;
	const seen = new Set();
	for (const candidate of candidates) {
		if (!candidate) continue;
		const dir = path.resolve(candidate);
		const key = dir.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		if (exclude && key === path.resolve(exclude.data).toLowerCase()) continue;
		if (!fs.existsSync(dir) || !containsCollections(dir)) continue;
		const time = Math.max(...DATA_FILES
			.map((file) => path.join(dir, file))
			.filter((file) => fs.existsSync(file))
			.map((file) => fs.statSync(file).mtimeMs));
		if (time > bestTime) {
			best = dir;
			bestTime = time;
		}
	}
	return best;
}

/**
 * Busca carpetas llamadas `data` con ficheros de la app dentro de las carpetas base, sin pasar de `maxDepth` niveles.
 * Sirve para encontrar los datos de la versión antigua aunque la nueva se haya puesto en otra carpeta.
 * @param {string[]} bases por ejemplo Escritorio, Descargas, Documentos y la carpeta del usuario
 * @param {{ maxDepth?: number, maxDirs?: number }} [options]
 * @returns {string[]}
 */
function findDataFolders(bases, { maxDepth = 3, maxDirs = 20000 } = {}) {
	const found = [];
	const visited = new Set();
	/** @type {{ dir: string, depth: number }[]} */
	const queue = bases.filter(Boolean).map((dir) => ({ dir: path.resolve(dir), depth: 0 }));
	while (queue.length > 0 && visited.size < maxDirs) {
		const { dir, depth } = /** @type {{ dir: string, depth: number }} */ (queue.shift());
		const key = dir.toLowerCase();
		if (visited.has(key)) continue;
		visited.add(key);
		let entries;
		try {
			entries = fs.readdirSync(dir, { withFileTypes: true });
		} catch {
			continue; // sin permisos o ya no existe
		}
		for (const entry of entries) {
			if (!entry.isDirectory()) continue;
			const name = entry.name.toLowerCase();
			if (name.startsWith('.') || name.startsWith('$') || SKIP_WHEN_SEARCHING.has(name)) continue;
			const child = path.join(dir, entry.name);
			if (name === 'data' && containsCollections(child)) {
				found.push(child);
			} else if (depth + 1 < maxDepth) {
				queue.push({ dir: child, depth: depth + 1 });
			}
		}
	}
	return found;
}

/**
 * Acepta tanto la carpeta `data` como la carpeta de la app que la contiene.
 * @param {string} dir
 * @returns {string | undefined} la carpeta con los ficheros, o undefined si no hay datos de la app
 */
function resolveLegacyDataDir(dir) {
	if (containsCollections(dir)) return dir;
	const inner = path.join(dir, 'data');
	return fs.existsSync(inner) && containsCollections(inner) ? inner : undefined;
}

/**
 * Cambia las rutas de imagen que apuntan a un fichero copiado por la ruta nueva.
 * @param {any} item
 * @param {Map<string, string>} renamed nombre de fichero en minúsculas → ruta nueva
 */
function rewriteImagePaths(item, renamed) {
	if (!item || typeof item !== 'object') return;
	if (typeof item.image === 'string' && item.image) {
		const target = renamed.get(path.basename(item.image.replace(/\\/g, '/')).toLowerCase());
		if (target) {
			item.image = target;
		}
	}
	if (Array.isArray(item.variants)) {
		item.variants.forEach((variant) => rewriteImagePaths(variant, renamed));
	}
}

/**
 * Copia los datos de la carpeta antigua a la nueva sin tocar la antigua (salvo un LEEME).
 * Con `replace`, las listas que no estén en la carpeta antigua quedan vacías (importación que sustituye todo).
 * @param {StoragePaths} paths
 * @param {string} legacyDir
 * @param {{ replace?: boolean }} [options]
 * @returns {{ from: string, collections: string[], images: number, skipped: string[] }}
 */
function migrateLegacyData(paths, legacyDir, { replace = false } = {}) {
	ensureDirs(paths);
	const renamed = new Map();
	const legacyImages = path.join(legacyDir, LEGACY_IMAGES_FOLDER);
	if (fs.existsSync(legacyImages)) {
		for (const name of fs.readdirSync(legacyImages)) {
			const source = path.join(legacyImages, name);
			if (!fs.statSync(source).isFile()) continue;
			const target = path.join(paths.images, name);
			fs.copyFileSync(source, target);
			renamed.set(name.toLowerCase(), toForwardSlashes(target));
		}
	}

	const collections = [];
	const skipped = [];
	for (const [collection, file] of Object.entries(COLLECTIONS)) {
		const source = path.join(legacyDir, file);
		if (!fs.existsSync(source)) {
			const current = path.join(paths.data, file);
			if (replace && !APP_ONLY_COLLECTIONS.has(collection) && fs.existsSync(current)) fs.unlinkSync(current);
			continue;
		}
		let items;
		try {
			items = JSON.parse(fs.readFileSync(source, 'utf8').replace(/^\uFEFF/, ''));
			if (!Array.isArray(items)) throw new Error('no es una lista');
		} catch {
			// Se copia tal cual: al leerlo la app avisará y no lo sobrescribirá.
			fs.copyFileSync(source, path.join(paths.data, file));
			skipped.push(file);
			continue;
		}
		items.forEach((item) => rewriteImagePaths(item, renamed));
		writeCollection(paths, collection, items);
		collections.push(collection);
	}

	try {
		fs.writeFileSync(path.join(legacyDir, LEGACY_README), [
			'Los datos de El Taller de Aurora se han copiado a:',
			'',
			`    ${paths.data}`,
			'',
			`Fecha: ${new Date().toLocaleString('es-ES')}`,
			'',
			'Esta carpeta ya no se usa, pero no se ha borrado nada por seguridad.',
			'',
		].join('\r\n'), 'utf8');
	} catch {
		// Puede no tener permisos de escritura; la migración ya está hecha.
	}

	return { from: legacyDir, collections, images: renamed.size, skipped };
}

/**
 * @param {Date} date
 */
function formatTimestamp(date) {
	const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}

/**
 * Crea una copia de seguridad de los ficheros de datos (sin imágenes).
 * @param {StoragePaths} paths
 * @param {{ reason?: string, now?: Date, keep?: number }} [options]
 * @returns {BackupInfo | undefined} undefined si no hay datos que copiar
 */
function createBackup(paths, { reason = 'manual', now = new Date(), keep = DEFAULT_KEEP_AUTO_BACKUPS } = {}) {
	if (!BACKUP_REASONS.includes(reason)) {
		throw new Error(`Tipo de copia desconocido: ${reason}`);
	}
	if (!hasData(paths)) {
		return undefined;
	}
	fs.mkdirSync(paths.backups, { recursive: true });
	let id = `${formatTimestamp(now)}_${reason}`;
	for (let n = 2; fs.existsSync(path.join(paths.backups, id)); n++) {
		id = `${formatTimestamp(now)}-${n}_${reason}`;
	}
	const dir = path.join(paths.backups, id);
	fs.mkdirSync(dir);
	for (const file of Object.values(COLLECTIONS)) {
		const source = path.join(paths.data, file);
		if (fs.existsSync(source)) {
			fs.copyFileSync(source, path.join(dir, file));
		}
	}
	if (reason === 'auto') {
		pruneAutoBackups(paths, keep);
	}
	return /** @type {BackupInfo} */ (listBackups(paths).find((backup) => backup.id === id));
}

/**
 * @typedef {{ id: string, date: string, reason: string, files: string[] }} BackupInfo
 */

/**
 * @param {StoragePaths} paths
 * @returns {BackupInfo[]} de la más reciente a la más antigua
 */
function listBackups(paths) {
	if (!fs.existsSync(paths.backups)) {
		return [];
	}
	const pattern = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})(?:-\d+)?_([a-z-]+)$/;
	return fs.readdirSync(paths.backups)
		.map((id) => ({ id, match: pattern.exec(id) }))
		.filter(({ id, match }) => match && fs.statSync(path.join(paths.backups, id)).isDirectory())
		.map(({ id, match }) => {
			const m = /** @type {RegExpExecArray} */ (match);
			const date = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
			const files = fs.readdirSync(path.join(paths.backups, id)).filter((f) => f.endsWith('.json'));
			return { id, date: date.toISOString(), reason: m[7], files };
		})
		.sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
}

/**
 * Borra las copias automáticas más antiguas. Las manuales no se tocan.
 * @param {StoragePaths} paths
 * @param {number} keep
 */
function pruneAutoBackups(paths, keep) {
	const autos = listBackups(paths).filter((backup) => backup.reason === 'auto');
	for (const backup of autos.slice(keep)) {
		fs.rmSync(path.join(paths.backups, backup.id), { recursive: true, force: true });
	}
}

/**
 * Restaura una copia. Antes guarda el estado actual como copia «antes-de-restaurar».
 * @param {StoragePaths} paths
 * @param {string} id
 * @returns {{ restored: string, safetyBackup: BackupInfo | undefined }}
 */
function restoreBackup(paths, id) {
	const backup = listBackups(paths).find((b) => b.id === id);
	if (!backup) {
		throw new Error(`No existe la copia ${id}`);
	}
	const dir = path.join(paths.backups, id);
	// Validar antes de tocar nada: si la copia está dañada no se restaura.
	const contents = new Map();
	for (const file of backup.files) {
		const raw = fs.readFileSync(path.join(dir, file), 'utf8');
		const parsed = JSON.parse(raw.replace(/^\uFEFF/, ''));
		if (!Array.isArray(parsed)) {
			throw new Error(`La copia ${id} tiene ${file} dañado`);
		}
		contents.set(file, raw);
	}
	const safetyBackup = createBackup(paths, { reason: 'antes-de-restaurar' });
	for (const file of Object.values(COLLECTIONS)) {
		const target = path.join(paths.data, file);
		if (contents.has(file)) {
			writeFileAtomic(target, contents.get(file));
		} else if (fs.existsSync(target)) {
			// En el momento de la copia esa lista no existía: queda vacía.
			fs.unlinkSync(target);
		}
	}
	return { restored: id, safetyBackup };
}

/**
 * Copia toda la carpeta de datos (con imágenes) dentro de `targetDir`.
 * @param {StoragePaths} paths
 * @param {string} targetDir
 * @param {Date} [now]
 * @returns {string} carpeta creada
 */
function exportData(paths, targetDir, now = new Date()) {
	const dest = path.join(targetDir, `${APP_FOLDER_NAME} - copia ${formatTimestamp(now)}`);
	fs.cpSync(paths.data, dest, { recursive: true, errorOnExist: true, force: false });
	return dest;
}

/**
 * ¿Está `file` dentro de `dir`?
 * @param {string} file
 * @param {string} dir
 */
function isInside(file, dir) {
	const relative = path.relative(path.resolve(dir), path.resolve(file));
	return !!relative && !relative.startsWith('..') && !path.isAbsolute(relative);
}

/** @param {string} p */
function toForwardSlashes(p) {
	return p.replace(/\\/g, '/');
}

module.exports = {
	COLLECTIONS,
	APP_FOLDER_NAME,
	DataReadError,
	resolveRoot,
	getPaths,
	ensureDirs,
	readCollection,
	writeCollection,
	writeFileAtomic,
	hasData,
	containsCollections,
	findLegacyDataDir,
	findDataFolders,
	resolveLegacyDataDir,
	migrateLegacyData,
	createBackup,
	listBackups,
	restoreBackup,
	exportData,
	isInside,
	toForwardSlashes,
};
