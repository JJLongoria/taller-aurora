# 0001. Guardar los datos en SQLite

- **Fecha:** 2026-12-18
- **Estado:** aceptada, con cambios en la [0007](0007-sqlite-como-almacen-de-documentos.md). Hecha en la Fase 2 con `node:sqlite` en lugar de `better-sqlite3`, una tabla por lista con los registros en JSON (sin tablas relacionadas ni claves foráneas) y las reglas en el renderer; cada operación se guarda en una sola transacción.

## Contexto

Hoy cada entidad es un fichero JSON (`materials.json`, `purchases.json`...) que se reescribe entero en cada guardado. Una sola operación, como registrar una compra (que crea la compra y suma stock), escribe en dos ficheros por separado: si falla la segunda escritura, los datos quedan inconsistentes. Nada impide borrar un material que usa un producto. Los informes (ventas por mes, beneficio por producto) habría que programarlos a mano sobre arrays.

La usuaria no debe instalar nada aparte de la app.

## Decisión

Usar **SQLite embebido** mediante `better-sqlite3`, ejecutado solo en el proceso principal de Electron:

- Todos los datos van en un único fichero `taller.db` dentro de la carpeta de datos (ver [0005](0005-carpeta-de-datos.md)).
- Cada operación de negocio («registrar compra», «registrar producción», «borrar venta»...) es **una transacción**: o se guarda entera o no se guarda.
- Claves foráneas para no poder borrar lo que está en uso sin decidir qué pasa con ello.
- Las copias de seguridad usan la API de backup de SQLite.
- Al arrancar la primera versión con SQLite, los JSON se importan automáticamente y se conservan sin tocar.

## Alternativas descartadas

- **JSON reforzado** (un solo fichero, escritura atómica y copias): es menos trabajo y se puede leer a mano, pero toda la integridad depende del código y los informes siguen siendo manuales.
- **`node:sqlite`** (el módulo integrado de Node): evita el módulo nativo, pero su disponibilidad dentro de Electron depende de la versión de Node que incluya cada versión de Electron. Se puede reconsiderar al actualizar Electron.
- **`sql.js`** (WASM): reescribe la base de datos entera en cada guardado, así que no tiene ventaja real sobre JSON.

## Consecuencias

- `better-sqlite3` es un módulo nativo: hay que recompilarlo para la versión de Electron. `electron-builder` lo hace automáticamente (Fase 4). Encaja con la actualización de Electron ([0002](0002-actualizar-angular-electron.md)).
- Hay que traducir los datos anidados (variantes dentro de productos, líneas de venta) a tablas relacionadas.
- La lógica de negocio pasa del renderer al proceso principal, detrás de una API pequeña. Esto también es lo que la hace testeable.
