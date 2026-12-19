// Puente entre la ventana y el proceso principal.
//
// La ventana se ejecuta aislada (contextIsolation y sandbox): no tiene Node ni acceso al disco.
// Lo único que ve es `window.taller`, con lo justo para pedir cosas al proceso principal,
// que es quien decide qué se puede hacer (ver los `ipcMain.handle` de main.js).
const { contextBridge, ipcRenderer } = require('electron');

/** Avisos que el proceso principal manda a la ventana. */
const EVENTS = new Set(['window-maximized', 'update-ready']);

contextBridge.exposeInMainWorld('taller', {
	/**
	 * Pide algo al proceso principal y devuelve la respuesta.
	 * @param {string} channel
	 * @param {...unknown} args
	 */
	invoke: (channel, ...args) => ipcRenderer.invoke(String(channel), ...args),

	/**
	 * Escucha un aviso del proceso principal. Devuelve una función para dejar de escuchar.
	 * @param {string} event
	 * @param {(...args: unknown[]) => void} listener
	 */
	on: (event, listener) => {
		if (!EVENTS.has(event) || typeof listener !== 'function') {
			throw new Error(`Aviso desconocido: ${event}`);
		}
		const wrapped = (_ipcEvent, ...args) => listener(...args);
		ipcRenderer.on(event, wrapped);
		return () => ipcRenderer.removeListener(event, wrapped);
	},
});
