# Registro de decisiones

Cada fichero recoge una decisión con este formato:

```markdown
# NNNN. Título

- **Fecha:** AAAA-MM-DD
- **Estado:** propuesta | aceptada | sustituida por NNNN

## Contexto
Qué problema había y qué restricciones importaban.

## Decisión
Qué se decidió.

## Alternativas descartadas
Qué más se consideró y por qué no.

## Consecuencias
Qué cambia, qué se gana y qué se pierde.
```

| Nº | Decisión | Estado |
|---|---|---|
| [0001](0001-sqlite.md) | Guardar los datos en SQLite embebido | aceptada, concretada en 0007 |
| [0002](0002-actualizar-angular-electron.md) | Actualizar Electron (Fase 2) y Angular (Fase 4) | aceptada y hecha (Electron 45, Angular 22) |
| [0003](0003-tono-cercano.md) | Tono cercano en los textos, pero diciendo siempre qué falla | aceptada |
| [0004](0004-tests.md) | Tests con Vitest y Playwright, independientes de Angular | aceptada |
| [0005](0005-carpeta-de-datos.md) | Datos en `Documentos\El Taller de Aurora` con copias automáticas | aceptada |
| [0006](0006-reglas-de-stock-precios-y-ventas.md) | Cómo se calculan el stock, los precios de los materiales y las unidades vendidas | aceptada |
| [0007](0007-sqlite-como-almacen-de-documentos.md) | SQLite como almacén de documentos con `node:sqlite`, una transacción por operación, movimientos del almacén y ventana aislada | aceptada |
| [0008](0008-fichas-ventanas-y-ayuda.md) | Fichas que avisan, una ventana cada vez y una ayuda enlazada desde cada pantalla, con capturas hechas solas | aceptada |
| [0009](0009-instalador-y-actualizaciones.md) | Instalador de Windows de un clic y actualizaciones automáticas desde GitHub, que se instalan al cerrar la app | aceptada; publicar, cambiado en 0010 |
| [0010](0010-integracion-y-publicacion-continuas.md) | Pruebas en cada pull request y publicación automática de cada cambio que llega a `main`, con el número de versión puesto solo | aceptada |
| [0011](0011-quitar-la-version-antigua.md) | La app quita sola la versión antigua (a la Papelera, con una copia de sus datos) cuando sus datos ya se han traído y no se ha usado después | aceptada |
| [0012](0012-la-app-nunca-falla-en-silencio.md) | La app nunca falla en silencio: `registro.txt` desde la primera línea, ventana que siempre se ve, recuperación si se cierra de golpe y sin aceleración gráfica | aceptada |
| [0013](0013-el-instalador-no-se-queda-colgado.md) | El instalador no se queda colgado: mira si la app está abierta sin PowerShell, dice lo que hace y lo apunta en `instalacion.txt` | aceptada |
