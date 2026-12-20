// @ts-check
/**
 * Que la ventana siempre se vea (ver docs/decisiones/0012-la-app-nunca-falla-en-silencio.md).
 *
 * Node puro: la ventana llega como objeto, para probarlo con Vitest.
 */

/** Si la ventana no está lista en este tiempo, se muestra igual: mejor una ventana a medio pintar que nada. */
const SHOW_ANYWAY_AFTER_MS = 10_000;

/**
 * @typedef {{
 *   once: (event: 'ready-to-show', listener: () => void) => unknown,
 *   show: () => void,
 *   maximize: () => void,
 *   isDestroyed: () => boolean,
 *   isVisible: () => boolean,
 *   isMinimized: () => boolean,
 *   restore: () => void,
 *   focus: () => void,
 * }} WindowLike
 */

/**
 * Muestra la ventana cuando está pintada (`ready-to-show`) o, si no lo está a tiempo, igualmente.
 * @param {WindowLike} win
 * @param {{
 *   maximize?: boolean,
 *   timeoutMs?: number,
 *   log?: (...args: unknown[]) => void,
 *   setTimeout?: (callback: () => void, ms: number) => unknown,
 *   elapsed?: () => number,
 * }} [options]
 * `elapsed`: cuánto lleva arrancando la app, para el registro.
 */
function showWhenReady(win, { maximize = true, timeoutMs = SHOW_ANYWAY_AFTER_MS, log = () => { }, setTimeout = globalThis.setTimeout, elapsed } = {}) {
	let shown = false;
	/** @param {string} message */
	const show = (message) => {
		if (shown || win.isDestroyed()) return;
		shown = true;
		if (maximize) win.maximize();
		win.show();
		log(elapsed ? `${message} (${elapsed()} ms desde que se abrió la app)` : message);
	};
	win.once('ready-to-show', () => show('Ventana mostrada'));
	setTimeout(() => show(`La ventana no estaba lista a los ${timeoutMs / 1000} s: se muestra igualmente`), timeoutMs);
}

/**
 * Pone delante la ventana (cuando se vuelve a abrir la app estando ya abierta). Si no se veía, la muestra.
 * @param {WindowLike | undefined} win
 * @returns {boolean} false si todavía no hay ventana
 */
function bringToFront(win) {
	if (!win || win.isDestroyed()) return false;
	if (win.isMinimized()) win.restore();
	if (!win.isVisible()) win.show();
	win.focus();
	return true;
}

module.exports = { SHOW_ANYWAY_AFTER_MS, showWhenReady, bringToFront };
