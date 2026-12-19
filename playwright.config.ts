import { defineConfig } from '@playwright/test';

const CI = !!process.env['CI'];

/**
 * Pruebas de extremo a extremo: arrancan la app Electron real (desde dist/) con una carpeta de datos temporal.
 * Ejecutar con `npm run test:e2e` (compila antes la app).
 * En GitHub Actions (CI), una prueba que falla se repite una vez y sale como «flaky» si pasa a la segunda.
 */
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 1,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [['list'], ['github']] : [['list']],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
