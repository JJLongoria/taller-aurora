// @ts-check
/**
 * Quita la versión antigua de la app (la de antes de todas las mejoras), para que tu madre no la abra sin querer
 * y apunte cosas donde ya no se ven. Ver docs/decisiones/0011-quitar-la-version-antigua.md.
 *
 * La versión antigua era una carpeta copiada a mano («El Taller de Aurora - Gestion-win32-x64», hecha con
 * electron-packager), con un acceso directo, y guardaba los datos en `data/`, al lado del .exe.
 *
 * Solo se quita si es seguro:
 * - Se reconoce sin dudas: un .exe y `resources/app/package.json` con `"name": "epoxy"`.
 * - Sus datos ya se han traído a la app nueva (su carpeta `data` tiene el LEEME que se deja al traerlos)
 *   y no se han tocado después. Si no, no se toca nada.
 * - No está abierta, y la app nueva no muestra fotos de su carpeta.
 * - Nunca se toca la carpeta de la app nueva ni la de sus datos.
 * - Antes se copia su carpeta `data` a `datos/app-antigua/`. Después la carpeta y sus accesos directos van a
 *   la Papelera (no se borran), así que siempre se pueden recuperar.
 *
 * Node puro, sin Electron (la Papelera y los accesos directos llegan como funciones), para probarlo con Vitest.
 */
const fs = require('fs');
const path = require('path');
const storage = require('./storage');

/** El nombre del paquete de la versión antigua (y de las de desarrollo antes de la Fase 4). */
const LEGACY_PACKAGE_NAME = 'epoxy';
/** El .exe que hacía `npm run package` en la versión antigua: un acceso directo roto a él también sobra. */
const LEGACY_EXE_NAME = 'el taller de aurora - gestion.exe';
/** Dentro de `datos/`: copia de la carpeta `data` de cada versión antigua que se quita. */
const OLD_APP_COPY_FOLDER = 'app-antigua';
/** Cuántos niveles se miran por debajo del Escritorio, Descargas y Documentos. */
const SEARCH_DEPTH = 2;

/**
 * @typedef {{ target: string, cwd?: string }} Shortcut
 * @typedef {{ dir: string, exes: string[], shortcuts: string[], dataDirs: string[] }} LegacyApp
 * @typedef {{ dir: string, reason: string }} KeptApp
 * @typedef {{ removed: string[], shortcuts: string[], kept: KeptApp[] }} CleanupReport
 */

/**
 * La ruta de verdad: con los nombres largos (no «RUNNER~1») y sin pasar por enlaces. Si no existe, la de siempre.
 * Así se comparan bien rutas que llegan por caminos distintos: un acceso directo, una carpeta de Windows...
 * @param {string} file
 * @returns {string}
 */
function realPath(file) {
	try {
		return fs.realpathSync.native(file);
	} catch {
		return path.resolve(file);
	}
}

/**
 * @param {string} dir
 * @returns {string[]} los .exe de la carpeta (sin entrar en subcarpetas)
 */
function exesIn(dir) {
	try {
		return fs.readdirSync(dir, { withFileTypes: true })
			.filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.exe'))
			.map((entry) => path.join(dir, entry.name));
	} catch {
		return [];
	}
}

/**
 * ¿Es esta carpeta la versión antigua de la app?
 * @param {string} dir
 * @returns {boolean}
 */
function isLegacyAppDir(dir) {
	// Lo más barato primero: se mira en muchas carpetas.
	if (!fs.existsSync(path.join(dir, 'resources'))) return false;
	// electron-packager deja la app sin empaquetar en resources/app; con asar, Electron también lee dentro de app.asar.
	for (const file of [path.join(dir, 'resources', 'app', 'package.json'), path.join(dir, 'resources', 'app.asar', 'package.json')]) {
		try {
			return JSON.parse(fs.readFileSync(file, 'utf8')).name === LEGACY_PACKAGE_NAME && exesIn(dir).length > 0;
		} catch {
			// no está, o no se puede leer: se prueba con el siguiente
		}
	}
	return false;
}

/**
 * Los .lnk de esas carpetas (y de sus subcarpetas, hasta `depth` niveles: el menú Inicio tiene carpetas).
 * @param {string[]} dirs
 * @param {number} [depth]
 * @returns {string[]}
 */
function listShortcuts(dirs, depth = 2) {
	/** @type {string[]} */
	const found = [];
	/** @param {string} dir @param {number} level */
	const visit = (dir, level) => {
		let entries;
		try {
			entries = fs.readdirSync(dir, { withFileTypes: true });
		} catch {
			return;
		}
		for (const entry of entries) {
			const full = path.join(dir, entry.name);
			if (entry.isFile() && entry.name.toLowerCase().endsWith('.lnk')) {
				found.push(full);
			} else if (entry.isDirectory() && level < depth) {
				visit(full, level + 1);
			}
		}
	};
	for (const dir of dirs.filter(Boolean)) visit(dir, 0);
	return found;
}

/**
 * Las carpetas de hasta `depth` niveles por debajo de cada base (sin contar la base).
 * @param {string[]} bases
 * @param {number} depth
 * @returns {string[]}
 */
function subfolders(bases, depth) {
	/** @type {string[]} */
	const found = [];
	/** @param {string} dir @param {number} level */
	const visit = (dir, level) => {
		let entries;
		try {
			entries = fs.readdirSync(dir, { withFileTypes: true });
		} catch {
			return;
		}
		for (const entry of entries) {
			if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name.startsWith('$')) continue;
			const full = path.join(dir, entry.name);
			found.push(full);
			if (level + 1 < depth) visit(full, level + 1);
		}
	};
	for (const base of bases.filter(Boolean)) visit(base, 0);
	return found;
}

/**
 * @param {string} dir ruta de verdad (`realPath`)
 * @param {string[]} protectedDirs rutas de verdad
 * @returns {boolean} si es una de esas carpetas, está dentro de una o tiene una dentro
 */
function touchesProtected(dir, protectedDirs) {
	return protectedDirs.some((other) => other.toLowerCase() === dir.toLowerCase()
		|| storage.isInside(dir, other) || storage.isInside(other, dir));
}

/**
 * @typedef {{
 *   shortcutDirs: string[],
 *   searchDirs: string[],
 *   protectedDirs: string[],
 *   readShortcut: (file: string) => Shortcut,
 * }} SearchOptions
 * `shortcutDirs`: dónde mirar los accesos directos (el Escritorio y el menú Inicio).
 * `searchDirs`: dónde buscar carpetas de la versión antigua sin acceso directo.
 * `protectedDirs`: las carpetas de la app nueva y de sus datos, que nunca se tocan.
 */

/**
 * Busca la versión antigua por sus accesos directos y en las carpetas habituales.
 * @param {SearchOptions} options
 * @returns {{ apps: LegacyApp[], brokenShortcuts: string[] }}
 */
function findLegacyApps({ shortcutDirs, searchDirs, protectedDirs, readShortcut }) {
	/** @type {Map<string, LegacyApp>} */
	const apps = new Map();
	/** @type {string[]} */
	const brokenShortcuts = [];
	const keepOut = protectedDirs.filter(Boolean).map(realPath);
	/** @param {string} dir */
	const appAt = (dir) => {
		const resolved = realPath(dir);
		const key = resolved.toLowerCase();
		const known = apps.get(key);
		if (known) return known;
		if (touchesProtected(resolved, keepOut) || !isLegacyAppDir(resolved)) return undefined;
		/** @type {LegacyApp} */
		const app = { dir: resolved, exes: exesIn(resolved), shortcuts: [], dataDirs: [path.join(resolved, 'data')] };
		apps.set(key, app);
		return app;
	};

	for (const file of listShortcuts(shortcutDirs)) {
		/** @type {Shortcut | undefined} */
		let shortcut;
		try {
			shortcut = readShortcut(file);
		} catch {
			continue; // no es un acceso directo que se pueda leer
		}
		const target = shortcut?.target;
		if (!target || !target.toLowerCase().endsWith('.exe')) continue;
		if (!fs.existsSync(target)) {
			// Roto: la carpeta ya no está. Si es la unidad la que no está (un pendrive), se deja.
			if (path.basename(target).toLowerCase() === LEGACY_EXE_NAME && fs.existsSync(path.parse(target).root)) {
				brokenShortcuts.push(file);
			}
			continue;
		}
		const app = appAt(path.dirname(target));
		if (!app) continue;
		app.shortcuts.push(file);
		// Si el acceso directo arrancaba la app en otra carpeta, sus datos estaban allí.
		if (shortcut.cwd) app.dataDirs.push(path.join(realPath(shortcut.cwd), 'data'));
	}
	for (const dir of subfolders(searchDirs, SEARCH_DEPTH)) appAt(dir);

	for (const app of apps.values()) {
		app.dataDirs = [...new Map(app.dataDirs.map((dir) => [path.resolve(dir).toLowerCase(), path.resolve(dir)])).values()];
	}
	return { apps: [...apps.values()], brokenShortcuts };
}

/**
 * Las carpetas `data` de las versiones antiguas que se encuentran: la app nueva busca ahí los datos que traer
 * (la versión antigua puede estar en cualquier sitio, pero tiene un acceso directo en el Escritorio).
 * @param {SearchOptions} options
 * @returns {string[]}
 */
function legacyDataDirs(options) {
	return findLegacyApps(options).apps.flatMap((app) => app.dataDirs);
}

/**
 * Por qué no se puede quitar todavía, o undefined si se puede.
 * @param {LegacyApp} app
 * @param {(exe: string) => boolean} isRunning
 * @param {string[] | Error} filesInUse fotos que la app nueva lee con su ruta completa, o por qué no se sabe
 * @returns {string | undefined}
 */
function reasonToKeep(app, isRunning, filesInUse) {
	for (const dataDir of app.dataDirs) {
		if (!fs.existsSync(dataDir) || !storage.containsCollections(dataDir)) continue;
		const readme = path.join(dataDir, storage.LEGACY_README);
		if (!fs.existsSync(readme)) {
			return `sus datos (${dataDir}) no se han traído a la app nueva`;
		}
		const broughtAt = fs.statSync(readme).mtimeMs;
		const changed = storage.DATA_FILES
			.map((file) => path.join(dataDir, file))
			.filter((file) => fs.existsSync(file) && fs.statSync(file).mtimeMs > broughtAt + 1000);
		if (changed.length > 0) {
			return `se ha usado después de traer sus datos (${changed.map((file) => path.basename(file)).join(', ')})`;
		}
	}
	if (app.exes.some(isRunning)) {
		return 'está abierta';
	}
	if (filesInUse instanceof Error) {
		return `no se sabe si la app nueva usa sus fotos (${filesInUse.message})`;
	}
	const photo = filesInUse.find((file) => storage.isInside(realPath(file), app.dir));
	if (photo) {
		return `la app nueva muestra fotos de su carpeta (${photo})`;
	}
	return undefined;
}

/**
 * Un .exe que está abierto no se puede abrir para escribir (Windows lo bloquea).
 * @param {string} exe
 * @returns {boolean}
 */
function isRunning(exe) {
	try {
		fs.closeSync(fs.openSync(exe, 'r+'));
		return false;
	} catch {
		return true; // abierto, o sin permiso para tocarlo: mejor no quitarlo
	}
}

/**
 * Copia la carpeta `data` de la versión antigua a `copyDir`, con un LEEME que dice de dónde es.
 * Si ya se copió (porque la Papelera falló otra vez), no se copia de nuevo. Lanza un error si no se puede copiar.
 * @param {LegacyApp} app
 * @param {string} copyDir
 * @param {Date} now
 */
function keepDataCopy(app, copyDir, now) {
	const source = path.join(app.dir, 'data');
	if (!fs.existsSync(source)) return;
	const from = `    ${app.dir}`;
	let target = path.join(copyDir, path.basename(app.dir));
	for (let n = 2; fs.existsSync(target); n++) {
		if (readText(path.join(target, 'LEEME.txt')).split(/\r?\n/).includes(from)) return;
		target = path.join(copyDir, `${path.basename(app.dir)} (${n})`);
	}
	fs.mkdirSync(target, { recursive: true });
	fs.cpSync(source, path.join(target, 'data'), { recursive: true });
	fs.writeFileSync(path.join(target, 'LEEME.txt'), [
		'Esta es una copia de los datos de la versión antigua de El Taller de Aurora,',
		'tal como estaban cuando se quitó de este ordenador:',
		'',
		from,
		'',
		'Tus datos ya están en la app nueva. Esta copia se guarda solo por seguridad.',
		'',
		`Fecha: ${now.toLocaleString('es-ES')}`,
		'',
	].join('\r\n'), 'utf8');
}

/** @param {string} file */
function readText(file) {
	try {
		return fs.readFileSync(file, 'utf8');
	} catch {
		return '';
	}
}

/**
 * Busca la versión antigua y, si es seguro, la lleva a la Papelera con sus accesos directos.
 * @param {SearchOptions & {
 *   copyDir: string,
 *   trash: (file: string) => Promise<void>,
 *   filesInUse: () => string[],
 *   isRunning?: (exe: string) => boolean,
 *   log?: (...args: any[]) => void,
 *   now?: Date,
 * }} options
 * `copyDir`: dónde se copia la carpeta `data` de cada una antes de quitarla.
 * `trash`: la lleva a la Papelera (`shell.trashItem`).
 * `filesInUse`: las fotos que la app nueva guarda con su ruta completa (de versiones anteriores).
 * @returns {Promise<CleanupReport>}
 */
async function removeLegacyApps(options) {
	const { copyDir, trash, log = () => { }, now = new Date() } = options;
	const { apps, brokenShortcuts } = findLegacyApps(options);
	/** @type {string[] | Error} */
	let filesInUse = [];
	if (apps.length > 0) {
		try {
			filesInUse = options.filesInUse();
		} catch (error) {
			filesInUse = error instanceof Error ? error : new Error(String(error));
		}
	}
	/** @type {CleanupReport} */
	const report = { removed: [], shortcuts: [], kept: [] };
	/** @param {string} file */
	const trashShortcut = async (file) => {
		try {
			await trash(file);
			report.shortcuts.push(file);
		} catch (error) {
			log('No se ha podido quitar el acceso directo', file, error);
		}
	};

	for (const app of apps) {
		const reason = reasonToKeep(app, options.isRunning ?? isRunning, filesInUse);
		if (reason) {
			report.kept.push({ dir: app.dir, reason });
			log('La versión antigua se queda en', app.dir, 'porque', reason);
			continue;
		}
		try {
			keepDataCopy(app, copyDir, now);
			await trash(app.dir);
		} catch (error) {
			report.kept.push({ dir: app.dir, reason: `no se ha podido quitar: ${error instanceof Error ? error.message : error}` });
			log('No se ha podido quitar la versión antigua de', app.dir, error);
			continue; // sus accesos directos se quedan: la app sigue ahí
		}
		report.removed.push(app.dir);
		log('Versión antigua llevada a la Papelera:', app.dir);
		for (const file of app.shortcuts) await trashShortcut(file);
	}
	for (const file of brokenShortcuts) await trashShortcut(file);
	return report;
}

module.exports = {
	LEGACY_PACKAGE_NAME,
	OLD_APP_COPY_FOLDER,
	isLegacyAppDir,
	findLegacyApps,
	legacyDataDirs,
	removeLegacyApps,
};
