import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { startUpdates, updatesEnabled, FIRST_CHECK_DELAY_MS, CHECK_INTERVAL_MS } = require('../../../electron/updates.js');

/** Un `autoUpdater` de mentira: se le hacen llegar los eventos a mano. */
class FakeUpdater extends EventEmitter {
  autoDownload = false;
  autoInstallOnAppQuit = false;
  logger: any = undefined;
  checks = 0;
  failNextCheck = false;

  feed: any = undefined;

  setFeedURL(options: any) {
    this.feed = options;
  }

  async checkForUpdates() {
    this.checks++;
    if (this.failNextCheck) {
      this.failNextCheck = false;
      throw new Error('sin internet');
    }
    return undefined;
  }
}

function setup({ feedUrl }: { feedUrl?: string } = {}) {
  const updater = new FakeUpdater();
  const onReady = vi.fn();
  const log = vi.fn();
  const timers: { first?: () => void; repeat?: () => void; firstDelay?: number; repeatEvery?: number } = {};
  const updates = startUpdates({
    updater,
    onReady,
    log,
    feedUrl,
    setTimeout: (callback: () => void, ms: number) => { timers.first = callback; timers.firstDelay = ms; },
    setInterval: (callback: () => void, ms: number) => { timers.repeat = callback; timers.repeatEvery = ms; },
  });
  return { updater, onReady, log, timers, updates };
}

/** Deja que terminen las promesas pendientes (la comprobación es asíncrona). */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('actualizaciones automáticas', () => {
  it('descarga sola y deja la instalación para cuando se cierre la app', () => {
    const { updater } = setup();
    expect(updater.autoDownload).toBe(true);
    expect(updater.autoInstallOnAppQuit).toBe(true);
    expect(updater.logger).toBeTruthy();
    // Sin más, busca donde dice electron-builder.yml (GitHub).
    expect(updater.feed).toBeUndefined();
  });

  it('las pruebas pueden decirle que busque en otra dirección', () => {
    const { updater } = setup({ feedUrl: 'http://127.0.0.1:1234/' });
    expect(updater.feed).toEqual({ provider: 'generic', url: 'http://127.0.0.1:1234/' });
  });

  it('mira si hay versión nueva un rato después de abrir y luego de vez en cuando', async () => {
    const { updater, timers } = setup();
    expect(updater.checks).toBe(0);
    expect(timers.firstDelay).toBe(FIRST_CHECK_DELAY_MS);
    expect(timers.repeatEvery).toBe(CHECK_INTERVAL_MS);

    timers.first!();
    await settle();
    expect(updater.checks).toBe(1);
    timers.repeat!();
    await settle();
    expect(updater.checks).toBe(2);
  });

  it('avisa cuando la versión nueva está descargada, y entonces deja de mirar', async () => {
    const { updater, timers, onReady, updates } = setup();
    expect(updates.status()).toEqual({ state: 'idle' });
    expect(updates.pendingVersion()).toBeUndefined();

    updater.emit('update-available', { version: '1.2.0' });
    expect(updates.status()).toEqual({ state: 'downloading', version: '1.2.0' });
    expect(updates.pendingVersion()).toBeUndefined();

    updater.emit('update-downloaded', { version: '1.2.0' });
    expect(onReady).toHaveBeenCalledWith('1.2.0');
    expect(updates.pendingVersion()).toBe('1.2.0');

    timers.repeat!();
    await settle();
    expect(updater.checks).toBe(0);
  });

  it('si no hay internet o algo falla, solo lo apunta: la app sigue y lo vuelve a intentar más tarde', async () => {
    const { updater, timers, onReady, log, updates } = setup();
    updater.failNextCheck = true;
    timers.first!();
    await settle();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('[actualizaciones]'), 'sin internet');

    // Un fallo a mitad de descarga: sin el «listener» de «error», el EventEmitter cerraría la app.
    updater.emit('update-available', { version: '1.2.0' });
    expect(() => updater.emit('error', new Error('descarga cortada'))).not.toThrow();
    expect(updates.status()).toEqual({ state: 'idle' });
    expect(onReady).not.toHaveBeenCalled();

    timers.repeat!();
    await settle();
    expect(updater.checks).toBe(2);
  });

  it('solo con la app instalada; en las pruebas solo si se les dice dónde mirar; y se puede desactivar', () => {
    expect(updatesEnabled({ isPackaged: true, env: {} })).toBe(true);
    expect(updatesEnabled({ isPackaged: false, env: {} })).toBe(false);
    expect(updatesEnabled({ isPackaged: true, env: { TALLER_DATA_DIR: 'C:\\pruebas' } })).toBe(false);
    expect(updatesEnabled({ isPackaged: true, env: { TALLER_DATA_DIR: 'C:\\pruebas', TALLER_ACTUALIZACIONES_DESDE: 'http://127.0.0.1:1/' } })).toBe(true);
    expect(updatesEnabled({ isPackaged: false, env: { TALLER_ACTUALIZACIONES_DESDE: 'http://127.0.0.1:1/' } })).toBe(false);
    expect(updatesEnabled({ isPackaged: true, env: { TALLER_SIN_ACTUALIZACIONES: '1' } })).toBe(false);
  });
});
