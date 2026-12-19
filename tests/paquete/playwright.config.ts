import { defineConfig } from '@playwright/test';

const CI = !!process.env['CI'];

/**
 * Prueba de la app empaquetada (release/win-unpacked), la misma que va en el instalador.
 * Ejecutar con `npm run test:paquete`, que compila y hace el instalador antes.
 * En GitHub Actions (CI), una prueba que falla se repite una vez, como las E2E.
 */
export default defineConfig({
  testDir: '.',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: 1,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [['list'], ['github']] : [['list']],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
