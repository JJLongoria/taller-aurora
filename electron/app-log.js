// @ts-check
/**
 * El registro de la app: un fichero de texto donde se apunta cómo arranca y qué falla.
 * Así, si en el ordenador de tu madre algo no va, se puede saber qué ha pasado
 * (ver docs/decisiones/0012-la-app-nunca-falla-en-silencio.md).
 *
 * Se escribe al momento (no se pierde nada si la app se cierra de golpe) y nunca lanza errores:
 * si no puede escribir en un fichero, prueba con el siguiente; si no puede en ninguno, no hace nada.
 *
 * Node puro, sin Electron, para probarlo con Vitest.
 */
const fs = require('fs');
const path = require('path');

/** Cuando el registro pasa de este tamaño, se guarda como «anterior» y se empieza otro. */
const MAX_LOG_BYTES = 1024 * 1024;

/**
 * @param {Date} date
 * @returns {string} 2026-12-20 10:30:05.123, en la hora del ordenador
 */
function formatTime(date) {
	const pad = (/** @type {number} */ n, size = 2) => String(n).padStart(size, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} `
		+ `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

/**
 * @param {unknown} part
 * @returns {string}
 */
function formatPart(part) {
	if (typeof part === 'string') return part;
	if (part instanceof Error) return part.stack || `${part.name}: ${part.message}`;
	if (part === undefined) return 'undefined';
	try {
		return JSON.stringify(part);
	} catch {
		return String(part);
	}
}

/**
 * @param {Date} date
 * @param {unknown[]} parts
 * @returns {string} una línea (o varias, si hay un error con su traza), terminada en salto de línea de Windows
 */
function formatEntry(date, parts) {
	return `${formatTime(date)}  ${parts.map(formatPart).join(' ')}`.replace(/\r?\n/g, '\r\n    ') + '\r\n';
}

/** @param {string} file */
function previousFile(file) {
	const ext = path.extname(file);
	return path.join(path.dirname(file), `${path.basename(file, ext)}-anterior${ext}`);
}

/**
 * @param {{
 *   files: string[],
 *   maxBytes?: number,
 *   now?: () => Date,
 *   echo?: (line: string) => void,
 * }} options
 * `files`: dónde escribir, por orden de preferencia (si uno falla, se pasa al siguiente).
 * `echo`: además, por la consola (en desarrollo).
 * @returns {{ write: (...parts: unknown[]) => void, file: () => string | undefined }}
 */
function createAppLog({ files, maxBytes = MAX_LOG_BYTES, now = () => new Date(), echo }) {
	const candidates = files.filter(Boolean);
	let index = 0;
	let prepared = false;

	/** Crea la carpeta y, si el registro ya es muy grande, lo guarda como anterior. */
	const prepare = (/** @type {string} */ file) => {
		fs.mkdirSync(path.dirname(file), { recursive: true });
		if (fs.existsSync(file) && fs.statSync(file).size > maxBytes) {
			fs.renameSync(file, previousFile(file));
		}
	};

	return {
		write(...parts) {
			const entry = formatEntry(now(), parts);
			echo?.(entry.trimEnd());
			while (index < candidates.length) {
				const file = candidates[index];
				try {
					if (!prepared) {
						prepare(file);
						prepared = true;
					}
					fs.appendFileSync(file, entry, 'utf8');
					return;
				} catch {
					index++;
					prepared = false;
				}
			}
		},
		file: () => candidates[index],
	};
}

module.exports = { MAX_LOG_BYTES, createAppLog, formatEntry };
