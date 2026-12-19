# 0002. Actualizar Angular y Electron

- **Fecha:** 2026-12-18
- **Estado:** aceptada y hecha. Electron en la Fase 2 (Electron 45, ventana aislada; ver [0007](0007-sqlite-como-almacen-de-documentos.md)). Angular en la Fase 4 (Angular 22; ver «Resultado» abajo).

## Contexto

La app usa Angular 14 (sin soporte desde noviembre de 2023) y Electron 20 (sin soporte desde 2023, con un Chromium antiguo). Además, la ventana tiene `nodeIntegration: true` y `contextIsolation: false`: cualquier contenido que se cuele en la página tendría acceso total al disco.

## Decisión

1. **Electron** se actualiza en la Fase 2, junto con el cambio a SQLite ([0001](0001-sqlite.md)), porque las dos cosas afectan a la comunicación entre procesos. Se activa `contextIsolation` y se expone una API mínima mediante `preload`.
2. **Angular** se actualiza en la Fase 4, de una versión mayor en una (`ng update`), con los tests de extremo a extremo como red de seguridad.

## Consecuencias

- Los tests se escriben con herramientas que no dependen de la versión de Angular ([0004](0004-tests.md)), así que no hay que rehacerlos al actualizar.
- Mientras tanto no se añaden dependencias nuevas que bloqueen la actualización.

## Resultado (Fase 4, 2026-12-19)

Angular 14 → 22, de una en una (15, 16, ... 22), con los 231 tests unitarios y los 26 E2E en verde después de cada paso. Lo que cambió:

- **Compilación:** el constructor `@angular/build:application` (esbuild) sustituye al de webpack. Compila en unos 7 s y deja la app directamente en `dist/`. Los ficheros se llaman distinto (`styles-HASH.css`).
- **Plantillas:** usan el control de flujo de Angular (`@if`, `@for` con `track`), migrado por `ng update`.
- **Componentes:** siguen en un solo `AppModule`, con `standalone: false`. Desde Angular 22 la detección de cambios por defecto es `OnPush`, pero la app cambia los datos en el sitio, así que todos los componentes declaran `ChangeDetectionStrategy.Eager` (lo puso la migración; los nuevos también deben llevarlo). Se mantiene `zone.js`.
- **La guarda de «cambios sin guardar»** es ahora una función (`unsavedChangesGuard`), como recomienda Angular.
- **Dependencias:**
  - fuera jQuery, el JavaScript de Bootstrap, `chart.js` y `@angular/animations`, que no se usaban;
  - ng-bootstrap 21 (pide `@angular/localize` y `@popperjs/core`);
  - TypeScript 6 (`paths` en lugar de `baseUrl`);
  - Vitest 5;
  - Node 22.22.3 o 24.15 como mínimo, que es lo que pide Angular 22.
- **Fallo encontrado por los E2E en Angular 18:** el buscador (`app-search-input`) lanzaba su búsqueda con un temporizador que podía saltar con el componente ya cerrado, y daba un error en la consola (NG0911). Ahora el temporizador se cancela al cerrarse y al elegir un resultado. Al elegir, eso evita además que una búsqueda tardía borre lo elegido.
- **El spinner** se queda solo con el estilo que se usa: los demás pasaban del límite de 8 kB de CSS por componente.
