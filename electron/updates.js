// Actualizaciones automáticas (docs/decisiones/0009-instalador-y-actualizaciones.md).
//
// Al abrir la app se mira en GitHub si hay una versión nueva. Si la hay, se descarga sin preguntar
// y se instala sola al cerrar la app; la ventana solo avisa de que está lista. Nunca se enseña un
// error de actualización: sin internet, o si algo falla, la app sigue igual y se vuelve a intentar.
//
// Este módulo no importa Electron: recibe el actualizador (`autoUpdater` de electron-updater) para poder probarlo.

/** Se espera un poco tras abrir la app para no competir con la carga de los datos. */
const FIRST_CHECK_DELAY_MS = 10 * 1000;
/** Si la app se queda abierta todo el día, se vuelve a mirar de vez en cuando. */
const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

/**
 * @typedef {object} UpdaterLike lo que se usa de `autoUpdater`
 * @property {boolean} autoDownload
 * @property {boolean} autoInstallOnAppQuit
 * @property {unknown} logger
 * @property {(event: string, listener: (...args: any[]) => void) => unknown} on
 * @property {() => Promise<unknown>} checkForUpdates
 * @property {(options: { provider: 'generic', url: string }) => void} setFeedURL
 */

/**
 * @typedef {object} UpdateStatus
 * @property {'idle' | 'downloading' | 'downloaded'} state
 * @property {string} [version] la versión nueva, si se está descargando o ya está lista
 */

/**
 * Empieza a buscar actualizaciones.
 * @param {{
 *   updater: UpdaterLike,
 *   onReady: (version: string) => void,
 *   log: (...args: unknown[]) => void,
 *   setTimeout?: (callback: () => void, ms: number) => unknown,
 *   setInterval?: (callback: () => void, ms: number) => unknown,
 *   feedUrl?: string,
 * }} options `onReady` se llama cuando la versión nueva está descargada y se instalará al cerrar.
 *   `feedUrl`: buscar en esa dirección (una carpeta con `latest.yml`) en vez de en GitHub; para las pruebas.
 */
function startUpdates({ updater, onReady, log, feedUrl, setTimeout = globalThis.setTimeout, setInterval = globalThis.setInterval }) {
	/** @type {UpdateStatus} */
	let status = { state: 'idle' };

	if (feedUrl) {
		updater.setFeedURL({ provider: 'generic', url: feedUrl });
	}

	updater.autoDownload = true;
	updater.autoInstallOnAppQuit = true;
	updater.logger = {
		info: (...args) => log('[actualizaciones]', ...args),
		warn: (...args) => log('[actualizaciones]', ...args),
		error: (...args) => log('[actualizaciones]', ...args),
		debug: () => undefined,
	};

	updater.on('update-available', (info) => {
		status = { state: 'downloading', version: info?.version };
	});
	updater.on('update-downloaded', (info) => {
		status = { state: 'downloaded', version: info?.version };
		onReady(String(info?.version ?? ''));
	});
	// Sin este «listener», un error del actualizador cerraría la app.
	updater.on('error', (error) => {
		log('[actualizaciones] No se ha podido buscar o descargar la versión nueva:', error?.message ?? error);
		if (status.state === 'downloading') {
			status = { state: 'idle' };
		}
	});

	const check = () => {
		// Si ya hay una lista para instalar, no hace falta mirar más hasta cerrar la app.
		if (status.state !== 'idle') {
			return;
		}
		Promise.resolve()
			.then(() => updater.checkForUpdates())
			.catch((error) => log('[actualizaciones] No se ha podido mirar si hay versión nueva:', error?.message ?? error));
	};
	setTimeout(check, FIRST_CHECK_DELAY_MS);
	setInterval(check, CHECK_INTERVAL_MS);

	return {
		/** @returns {UpdateStatus} */
		status: () => ({ ...status }),
		/** La versión que se instalará al cerrar la app, si hay una descargada. */
		pendingVersion: () => (status.state === 'downloaded' ? status.version : undefined),
	};
}

/**
 * Solo se busca con la app instalada, y no si se desactiva a mano con TALLER_SIN_ACTUALIZACIONES=1.
 * En las pruebas (que usan TALLER_DATA_DIR) solo si se les dice dónde mirar con TALLER_ACTUALIZACIONES_DESDE
 * (tests/paquete/): así nunca descargan nada de GitHub.
 * @param {{ isPackaged: boolean, env: Record<string, string | undefined> }} options
 */
function updatesEnabled({ isPackaged, env }) {
	if (!isPackaged || env['TALLER_SIN_ACTUALIZACIONES'] === '1') {
		return false;
	}
	return !env['TALLER_DATA_DIR'] || !!env['TALLER_ACTUALIZACIONES_DESDE'];
}

module.exports = { startUpdates, updatesEnabled, FIRST_CHECK_DELAY_MS, CHECK_INTERVAL_MS };
