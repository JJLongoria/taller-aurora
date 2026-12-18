# 0002. Actualizar Angular y Electron

- **Fecha:** 2026-12-18
- **Estado:** aceptada. Electron hecho en la Fase 2 (Electron 45, ventana aislada; ver [0007](0007-sqlite-como-almacen-de-documentos.md)). Angular, pendiente para la Fase 4.

## Contexto

La app usa Angular 14 (sin soporte desde noviembre de 2023) y Electron 20 (sin soporte desde 2023, con un Chromium antiguo). Además, la ventana tiene `nodeIntegration: true` y `contextIsolation: false`: cualquier contenido que se cuele en la página tendría acceso total al disco.

## Decisión

1. **Electron** se actualiza en la Fase 2, junto con el cambio a SQLite ([0001](0001-sqlite.md)), porque las dos cosas afectan a la comunicación entre procesos. Se activa `contextIsolation` y se expone una API mínima mediante `preload`.
2. **Angular** se actualiza en la Fase 4, de una versión mayor en una (`ng update`), con los tests de extremo a extremo como red de seguridad.

## Consecuencias

- Los tests se escriben con herramientas que no dependen de la versión de Angular ([0004](0004-tests.md)), así que no hay que rehacerlos al actualizar.
- Mientras tanto no se añaden dependencias nuevas que bloqueen la actualización.
