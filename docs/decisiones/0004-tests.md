# 0004. Estrategia de tests: Vitest y Playwright

- **Fecha:** 2026-12-18
- **Estado:** aceptada

## Contexto

`ng test` (Karma + Jasmine) no funciona: faltan `karma.conf.js` y `src/test.ts`, y los 80 `*.spec.ts` son los ficheros vacíos que genera Angular CLI. Karma está obsoleto. Además se va a actualizar Angular ([0002](0002-actualizar-angular-electron.md)), así que unos tests atados a su versión habría que rehacerlos.

## Decisión

Dos niveles de tests, ninguno de ellos dependiente de Angular:

1. **Vitest** (`npm test`): para la lógica pura (cálculo de precios, unidades, movimientos de stock y resumen) y para el proceso principal (almacenamiento, copias de seguridad y migración). Es rápido y se ejecuta en cada cambio.
2. **Playwright con Electron** (`npm run test:e2e`): arranca la app real con una carpeta de datos temporal (`TALLER_DATA_DIR`) y recorre lo que hace la usuaria (crear un material, registrar una compra, comprobar el stock...).

Los tests viven en `tests/`:

- `tests/unit/`
- `tests/e2e/`
- `tests/fixtures/`

Se borran los `*.spec.ts` vacíos y la configuración de Karma.

## Alternativas descartadas

- **Restaurar Karma:** está obsoleto y es lento.
- **Jest con `jest-preset-angular`:** ata los tests a la versión de Angular.
- **Tests de componentes con TestBed:** se reconsideran después de actualizar Angular. Para entonces, la lógica importante ya estará fuera de los componentes.

## Consecuencias

Para que se pueda probar, la lógica de negocio tiene que salir de los componentes. Eso es justo la Fase 1 del plan.
