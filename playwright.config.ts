import { defineConfig } from '@playwright/test';

/**
 * Pruebas de extremo a extremo: arrancan la app Electron real (desde dist/) con una carpeta de datos temporal.
 * Ejecutar con `npm run test:e2e` (compila antes la app).
 */
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: [['list']],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
