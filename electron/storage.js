// @ts-check
/**
 * Carpetas y ficheros de la app (proceso principal): dónde van los datos, datos de versiones anteriores,
 * fotos y carpetas de copias de seguridad. Los datos en sí están en la base de datos (`database.js`).
 *
 * Node puro, sin Electron, para poder probarlo con Vitest.
 * Decisiones: docs/decisiones/0005-carpeta-de-datos.md y 0007-sqlite-como-almacen-de-documentos.md
 */
const fs = require('fs');
const path = require('path');

/** Listas de las versiones con ficheros JSON: nombre de la lista → fichero. */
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

/** Listas que la versión antigua no tenía: no sirven para reconocer una carpeta de datos antigua. */
const APP_ONLY_FILES = new Set(['settings.json']);
const DATA_FILES = Object.values(COLLECTIONS).filter((file) => !APP_ONLY_FILES.has(file));

const APP_FOLDER_NAME = 'El Taller de Aurora';
const DATA_FOLDER = 'datos';
const DATABASE_FILE = 'taller.db';
const IMAGES_FOLDER = 'imagenes';
const BACKUPS_FOLDER = 'copias';
/** Donde se guardan los ficheros JSON de la versión anterior después de pasarlos a la base de datos. */
const PREVIOUS_VERSION_FOLDER = 'version-anterior';
/** Carpetas de fotos que puede traer una carpeta de datos antigua. */
const IMAGE_FOLDERS = ['images', IMAGES_FOLDER];
const LEGACY_README = 'LEEME - los datos se han movido.txt';
const BACKUP_REASONS = Object.freeze(['auto', 'manual', 'antes-de-restaurar', 'antes-de-importar', 'antes-de-actualizar']);
/**
 * Las copias que se hacen solas y se van borrando: cuántas se guardan de cada tipo.
 * Las demás (las que haces tú y las de antes de restaurar o de traer datos) no se borran nunca.
 */
const KEEP_BACKUPS = Object.freeze({ 'auto': 30, 'antes-de-actualizar': 10 });
/** Carpetas que no merece la pena recorrer al buscar datos antiguos. */
const SKIP_WHEN_SEARCHING = new Set(['node_modules', 'appdata', 'windows', '$recycle.bin', 'program files', 'program files (x86)', 'programdata']);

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
		database: path.join(data, DATABASE_FILE),
		images: path.join(data, IMAGES_FOLDER),
		previousVersion: path.join(data, PREVIOUS_VERSION_FOLDER),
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

// ---------------------------------------------------------------- Datos en ficheros JSON (versiones anteriores)

/**
 * @param {string} dir
 * @returns {boolean} true si la carpeta contiene al menos un fichero de datos de la app
 */
function containsCollections(dir) {
	return DATA_FILES.some((file) => fs.existsSync(path.join(dir, file)));
}

/**
 * @typedef {{ collection: string, file: string, reason: string, original: string }} UnreadableFile
 * @typedef {{ collections: Record<string, any[]>, unreadable: UnreadableFile[] }} JsonFolder
 */

/**
 * Lee las listas que haya en una carpeta de datos JSON. Las que no se pueden leer se devuelven aparte, con su contenido.
 * @param {string} dir
 * @returns {JsonFolder}
 */
function readJsonFolder(dir) {
	/** @type {Record<string, any[]>} */
	const collections = {};
	/** @type {UnreadableFile[]} */
	const unreadable = [];
	for (const [collection, file] of Object.entries(COLLECTIONS)) {
		const fullPath = path.join(dir, file);
		if (!fs.existsSync(fullPath)) continue;
		const original = fs.readFileSync(fullPath, 'utf8');
		try {
			const parsed = JSON.parse(original.replace(/^\uFEFF/, ''));
			if (!Array.isArray(parsed)) {
				throw new Error('el contenido no es una lista');
			}
			collections[collection] = parsed;
		} catch (error) {
			unreadable.push({
				collection,
				file,
				reason: `No se ha podido leer ${file}: ${error instanceof Error ? error.message : String(error)}`,
				original,
			});
		}
	}
	return { collections, unreadable };
}

/**
 * De entre las carpetas candidatas, devuelve la que tiene datos antiguos más recientes.
 * @param {string[]} candidates
 * @param {StoragePaths} [exclude] carpeta actual, para no traer datos de sí misma
 * @returns {string | undefined}
 */
function findLegacyDataDir(candidates, exclude) {
	let best;
	let bestTime = -1;
	const seen = new Set();
	const excluded = exclude ? [exclude.data, exclude.previousVersion].map((dir) => path.resolve(dir).toLowerCase()) : [];
	for (const candidate of candidates) {
		if (!candidate) continue;
		const dir = path.resolve(candidate);
		const key = dir.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		if (excluded.includes(key)) continue;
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
 *
 * Se hace antes de abrir la ventana, así que tiene un límite de tiempo (`maxMs`): en un ordenador lento,
 * con muchas carpetas, tu madre no vería nada mientras tanto.
 * @param {string[]} bases por ejemplo Escritorio, Descargas, Documentos y la carpeta del usuario
 * @param {{ maxDepth?: number, maxDirs?: number, maxMs?: number, now?: () => number }} [options]
 * @returns {string[]}
 */
function findDataFolders(bases, { maxDepth = 3, maxDirs = 20000, maxMs = 5000, now = Date.now } = {}) {
	const found = [];
	const visited = new Set();
	const deadline = now() + maxMs;
	/** @type {{ dir: string, depth: number }[]} */
	const queue = bases.filter(Boolean).map((dir) => ({ dir: path.resolve(dir), depth: 0 }));
	while (queue.length > 0 && visited.size < maxDirs && now() < deadline) {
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
 * Pasa los ficheros JSON de la carpeta de datos a `version-anterior`, con un LEEME, para que quede claro que ya no se usan.
 * No borra nada.
 * @param {StoragePaths} paths
 * @returns {string[]} ficheros movidos
 */
function moveJsonToPreviousVersion(paths) {
	const files = Object.values(COLLECTIONS).filter((file) => fs.existsSync(path.join(paths.data, file)));
	if (files.length === 0) return [];
	fs.mkdirSync(paths.previousVersion, { recursive: true });
	const moved = [];
	for (const file of files) {
		let target = path.join(paths.previousVersion, file);
		for (let n = 2; fs.existsSync(target); n++) {
			target = path.join(paths.previousVersion, file.replace(/\.json$/, `-${n}.json`));
		}
		try {
			fs.renameSync(path.join(paths.data, file), target);
			moved.push(file);
		} catch {
			// Si el fichero está bloqueado se queda donde está: los datos ya están en la base de datos.
		}
	}
	writeReadme(paths.previousVersion, [
		'Estos ficheros son los datos de la versión anterior de El Taller de Aurora.',
		'',
		`Ya no se usan: tus datos están ahora en «${DATABASE_FILE}», en la carpeta de arriba.`,
		'No se han borrado por seguridad.',
	]);
	return moved;
}

/**
 * Deja un LEEME en la carpeta de datos antigua diciendo adónde se han llevado los datos.
 * @param {string} legacyDir
 * @param {StoragePaths} paths
 */
function writeLegacyReadme(legacyDir, paths) {
	writeReadme(legacyDir, [
		'Los datos de El Taller de Aurora se han copiado a:',
		'',
		`    ${paths.data}`,
		'',
		'Esta carpeta ya no se usa, pero no se ha borrado nada por seguridad.',
	], LEGACY_README);
}

/**
 * @param {string} dir
 * @param {string[]} lines
 * @param {string} [name]
 */
function writeReadme(dir, lines, name = 'LEEME.txt') {
	try {
		fs.writeFileSync(path.join(dir, name), [...lines, '', `Fecha: ${new Date().toLocaleString('es-ES')}`, ''].join('\r\n'), 'utf8');
	} catch {
		// Puede no tener permisos de escritura; no es importante.
	}
}

// ---------------------------------------------------------------- Fotos

/**
 * ¿Es un nombre de fichero sin carpetas? (Las fotos se guardan solo con su nombre, dentro de `datos/imagenes`.)
 * @param {unknown} name
 * @returns {name is string}
 */
function isImageName(name) {
	// eslint-disable-next-line no-control-regex
	return typeof name === 'string' && /^[^\\/:*?"<>|\u0000-\u001f]+$/.test(name) && name !== '.' && name !== '..';
}

/**
 * Copia las fotos de una carpeta de datos (sus subcarpetas `images` o `imagenes`) a la carpeta de fotos de la app.
 * @param {string} sourceDir
 * @param {StoragePaths} paths
 * @returns {number} fotos copiadas
 */
function copyImages(sourceDir, paths) {
	let copied = 0;
	for (const folder of IMAGE_FOLDERS) {
		const dir = path.join(sourceDir, folder);
		if (!fs.existsSync(dir) || path.resolve(dir).toLowerCase() === path.resolve(paths.images).toLowerCase()) continue;
		for (const name of fs.readdirSync(dir)) {
			const source = path.join(dir, name);
			if (!fs.statSync(source).isFile()) continue;
			fs.copyFileSync(source, path.join(paths.images, name));
			copied++;
		}
	}
	return copied;
}

/**
 * Las versiones anteriores guardaban la ruta completa de cada foto. Ahora se guarda solo su nombre (D7),
 * para que no dependa de en qué carpeta u ordenador estén los datos.
 *
 * Si la foto está en la carpeta de fotos de la app, se queda su nombre; si no, la ruta se deja como estaba
 * (no se pierde nada y la app la intenta mostrar igual).
 * @param {any[]} items registros de una lista (se cambian en el sitio)
 * @param {StoragePaths} paths
 */
function normalizeImagePaths(items, paths) {
	/** @param {any} item */
	const visit = (item) => {
		if (!item || typeof item !== 'object') return;
		if (typeof item.image === 'string' && item.image && !isImageName(item.image)) {
			const name = path.basename(item.image.replace(/\\/g, '/'));
			if (isImageName(name) && fs.existsSync(path.join(paths.images, name))) {
				item.image = name;
			}
		}
		if (Array.isArray(item.variants)) {
			item.variants.forEach(visit);
		}
	};
	items.forEach(visit);
}

// ---------------------------------------------------------------- Copias de seguridad (carpetas)

/**
 * @param {Date} date
 */
function formatTimestamp(date) {
	const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}

/**
 * @typedef {{ id: string, date: string, reason: string, files: string[] }} BackupInfo
 */

/**
 * Crea la carpeta de una copia nueva.
 * @param {StoragePaths} paths
 * @param {string} reason
 * @param {Date} now
 * @returns {{ id: string, dir: string }}
 */
function newBackupDir(paths, reason, now) {
	if (!BACKUP_REASONS.includes(reason)) {
		throw new Error(`Tipo de copia desconocido: ${reason}`);
	}
	fs.mkdirSync(paths.backups, { recursive: true });
	let id = `${formatTimestamp(now)}_${reason}`;
	for (let n = 2; fs.existsSync(path.join(paths.backups, id)); n++) {
		id = `${formatTimestamp(now)}-${n}_${reason}`;
	}
	const dir = path.join(paths.backups, id);
	fs.mkdirSync(dir);
	return { id, dir };
}

/**
 * Las copias son carpetas con `taller.db` (desde esta versión) o con ficheros JSON (versiones anteriores).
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
			const files = fs.readdirSync(path.join(paths.backups, id)).filter((f) => f.endsWith('.json') || f === DATABASE_FILE);
			return { id, date: date.toISOString(), reason: m[7], files };
		})
		.sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
}

/**
 * Borra las copias más antiguas de un tipo y deja las `keep` más recientes. Las de otros tipos no se tocan.
 * @param {StoragePaths} paths
 * @param {string} reason
 * @param {number} keep
 */
function pruneBackups(paths, reason, keep) {
	const ofReason = listBackups(paths).filter((backup) => backup.reason === reason);
	for (const backup of ofReason.slice(keep)) {
		fs.rmSync(path.join(paths.backups, backup.id), { recursive: true, force: true });
	}
}

// ---------------------------------------------------------------- Utilidades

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
	DATA_FILES,
	LEGACY_README,
	APP_FOLDER_NAME,
	DATABASE_FILE,
	BACKUP_REASONS,
	KEEP_BACKUPS,
	resolveRoot,
	getPaths,
	ensureDirs,
	containsCollections,
	readJsonFolder,
	findLegacyDataDir,
	findDataFolders,
	resolveLegacyDataDir,
	moveJsonToPreviousVersion,
	writeLegacyReadme,
	isImageName,
	copyImages,
	normalizeImagePaths,
	formatTimestamp,
	newBackupDir,
	listBackups,
	pruneBackups,
	isInside,
	toForwardSlashes,
};
