import { defineConfig } from '@playwright/test';

/**
 * Prueba de la app empaquetada (release/win-unpacked), la misma que va en el instalador.
 * Ejecutar con `npm run test:paquete`, que compila y hace el instalador antes.
 */
export default defineConfig({
  testDir: '.',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [['list']],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
