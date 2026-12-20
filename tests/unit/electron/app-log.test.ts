import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createAppLog, formatEntry } = require('../../../electron/app-log.js');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { showWhenReady, bringToFront, SHOW_ANYWAY_AFTER_MS } = require('../../../electron/window.js');

let tmp: string;

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'taller-registro-'));
});

afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

const at = new Date(2026, 11, 20, 9, 5, 3, 7);

describe('el registro de la app', () => {
  it('apunta cada cosa en una línea con la hora, y los errores con su traza', () => {
    const error = new Error('No se ha podido abrir');
    error.stack = 'Error: No se ha podido abrir\n    at abrir (main.js:10:5)';

    expect(formatEntry(at, ['Arrancando', '1.0.3', { windows: '10.0.19045' }])).toBe('2026-12-20 09:05:03.007  Arrancando 1.0.3 {"windows":"10.0.19045"}\r\n');
    expect(formatEntry(at, ['Falló:', error])).toBe('2026-12-20 09:05:03.007  Falló: Error: No se ha podido abrir\r\n        at abrir (main.js:10:5)\r\n');
  });

  it('crea la carpeta y va añadiendo al final, también entre una vez y otra que se abre la app', () => {
    const file = path.join(tmp, 'El Taller de Aurora', 'registro.txt');

    createAppLog({ files: [file], now: () => at }).write('primera vez');
    createAppLog({ files: [file], now: () => at }).write('segunda vez');

    expect(fs.readFileSync(file, 'utf8')).toBe('2026-12-20 09:05:03.007  primera vez\r\n2026-12-20 09:05:03.007  segunda vez\r\n');
  });

  it('si ha crecido demasiado, lo guarda como «anterior» y empieza otro', () => {
    const file = path.join(tmp, 'registro.txt');
    fs.writeFileSync(file, 'x'.repeat(200));

    const log = createAppLog({ files: [file], maxBytes: 100, now: () => at });
    log.write('nuevo');
    log.write('otra');

    expect(fs.readFileSync(path.join(tmp, 'registro-anterior.txt'), 'utf8')).toBe('x'.repeat(200));
    expect(fs.readFileSync(file, 'utf8').split('\r\n').filter(Boolean)).toHaveLength(2);
  });

  it('si no puede escribir en un sitio, escribe en el siguiente; y si no puede en ninguno, no falla', () => {
    const blocked = path.join(tmp, 'es-un-fichero');
    fs.writeFileSync(blocked, '');
    const fallback = path.join(tmp, 'otro', 'registro.txt');

    const log = createAppLog({ files: [path.join(blocked, 'registro.txt'), fallback], now: () => at });
    log.write('hola');

    expect(fs.readFileSync(fallback, 'utf8')).toContain('hola');
    expect(log.file()).toBe(fallback);
    expect(() => createAppLog({ files: [path.join(blocked, 'registro.txt')] }).write('nada')).not.toThrow();
  });

  it('en desarrollo, también lo enseña por la consola', () => {
    const echo = vi.fn();
    createAppLog({ files: [path.join(tmp, 'registro.txt')], now: () => at, echo }).write('hola');
    expect(echo).toHaveBeenCalledWith('2026-12-20 09:05:03.007  hola');
  });
});

/** Una ventana de mentira: guarda lo que se le ha hecho. */
class FakeWindow extends EventEmitter {
  visible = false;
  minimized = false;
  destroyed = false;
  calls: string[] = [];
  show() { this.visible = true; this.calls.push('show'); }
  maximize() { this.calls.push('maximize'); }
  restore() { this.minimized = false; this.calls.push('restore'); }
  focus() { this.calls.push('focus'); }
  isVisible() { return this.visible; }
  isMinimized() { return this.minimized; }
  isDestroyed() { return this.destroyed; }
}

describe('que la ventana siempre se vea', () => {
  function setup() {
    const win = new FakeWindow();
    const log = vi.fn();
    let timer: (() => void) | undefined;
    let delay: number | undefined;
    showWhenReady(win, { log, elapsed: () => 1234, setTimeout: (callback: () => void, ms: number) => { timer = callback; delay = ms; } });
    return { win, log, fireTimer: () => timer?.(), delay: () => delay };
  }

  it('se muestra, maximizada, en cuanto está pintada; y lo apunta', () => {
    const { win, log, fireTimer } = setup();

    win.emit('ready-to-show');
    fireTimer();

    expect(win.calls).toEqual(['maximize', 'show']);
    expect(log).toHaveBeenCalledOnce();
    expect(log).toHaveBeenCalledWith('Ventana mostrada (1234 ms desde que se abrió la app)');
  });

  it('si no llega a estar pintada, se muestra igual al cabo de un rato', () => {
    const { win, log, fireTimer, delay } = setup();

    fireTimer();
    win.emit('ready-to-show');

    expect(delay()).toBe(SHOW_ANYWAY_AFTER_MS);
    expect(win.calls).toEqual(['maximize', 'show']);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('se muestra igualmente'));
  });

  it('volver a abrir la app pone delante la ventana que ya había, aunque no se viera o estuviera minimizada', () => {
    const win = new FakeWindow();
    win.minimized = true;

    expect(bringToFront(win)).toBe(true);
    expect(win.calls).toEqual(['restore', 'show', 'focus']);
    expect(bringToFront(undefined)).toBe(false);
  });
});
