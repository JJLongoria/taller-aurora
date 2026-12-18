import { defineConfig } from '@playwright/test';

/**
 * Capturas de pantalla con la app Electron real (desde dist/). No son pruebas: `npm test:e2e` no las ejecuta.
 * - `ayuda.spec.ts`: las capturas de la ayuda (`npm run capturas-ayuda`).
 * - `recorrido.spec.ts`: una captura de cada pantalla para revisar la interfaz (solo con TALLER_CAPTURAS=<carpeta>).
 */
export default defineConfig({
  testDir: '.',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: [['list']],
});
