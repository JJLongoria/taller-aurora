# 0007. SQLite como almacén de documentos, con `node:sqlite` y una ventana aislada

- **Fecha:** 2026-12-18
- **Estado:** aceptada. Concreta y cambia en parte la [0001](0001-sqlite.md) y completa la parte de Electron de la [0002](0002-actualizar-angular-electron.md).

## Contexto

La [0001](0001-sqlite.md) decidió pasar a SQLite con `better-sqlite3`, tablas relacionadas con claves foráneas y las reglas de negocio en el proceso principal. Al llegar a la Fase 2, varias cosas habían cambiado:

- La Fase 1 dejó las reglas en un núcleo con tipos y probado (`src/libs/domain/`), aplicado por `OperationsService` en el renderer. Moverlas al proceso principal suponía reescribirlas en JavaScript sin tipos o duplicarlas.
- Las pantallas y los servicios trabajan con registros enteros: productos con sus variantes dentro, ventas con sus líneas, encargos con sus piezas. Pasarlos a tablas relacionadas obligaba a tocar todas las pantallas a la vez, justo antes de que la Fase 3 las revise para mejorar la experiencia de uso.
- Electron 45 trae Node 24, que incluye **`node:sqlite`**: SQLite sin módulo nativo que compilar.
- Lo que de verdad faltaba era que **cada operación se guarde entera o no se guarde**, y poder explicar de dónde sale el stock.

## Decisión

### Almacenamiento

1. **`node:sqlite`** en el proceso principal, en lugar de `better-sqlite3`. Todo el acceso está en `electron/database.js` (Node puro, probado con Vitest). Las copias de seguridad, la restauración y la importación de la versión anterior están en `electron/store.js`.
2. **Una tabla por lista y una fila por registro**: `id` y el registro entero en JSON (`CHECK (json_valid(data))`), leído en el orden en que se creó. Los registros tienen la misma forma que antes, así que pantallas, servicios y núcleo no cambian de forma. Todo va en un único fichero, `datos/taller.db`. La versión del esquema está en `PRAGMA user_version` y `synchronous = FULL`. Se usa el diario normal de SQLite, no WAL (ver alternativas).
3. **Cada operación es una transacción.** El renderer sigue calculando con el núcleo, pero `DataStoreService.transaction()` junta todo lo que cambia una operación en un solo conjunto de cambios, por ejemplo la compra más el stock y los precios de sus materiales. El proceso principal lo aplica con `BEGIN IMMEDIATE … COMMIT` (canal `saveChanges`).
   - Los guardados van en cola y en orden.
   - Si uno falla, no se guarda nada de esa operación. La app vuelve a cargar los datos de la base de datos (lo que se ve es lo que hay guardado) y avisa.
   - Lo que estaba en cola detrás del fallo se descarta, porque se calculó sobre datos que ya no valen.
4. **Movimientos del almacén** (`stock_movements`). El proceso principal apunta, dentro de la misma transacción, cada cambio en la cantidad de un material: cuánto cambió, cuánto quedó, el motivo y qué lo causó.
   - Motivos: `compra`, `compra-borrada`, `produccion`, `encargo`, `ajuste` (cambio a mano), `alta` (material nuevo) e `inicial`.
   - `inicial` es lo que había al traer datos que no tenían historial.
   - La suma de los movimientos de un material es siempre su cantidad, y hay un test que lo comprueba.
   - La ficha del material enseña los últimos 30 movimientos.
   - El stock se sigue calculando por incrementos ([0006](0006-reglas-de-stock-precios-y-ventas.md)), pero ahora queda rastro de cada cambio.
5. **Listas que no se pudieron leer.** Si un fichero de la versión anterior está dañado al traerlo, la lista queda bloqueada (`blocked_collections`) con su contenido original guardado. La app avisa y no deja guardar esa lista hasta que se restaure una copia o se vuelvan a traer los datos. Es la misma protección de la Fase 0 (D3, D4): nunca se guarda una lista vacía encima de una que no se pudo leer.

### Migración, copias y fotos

6. **Migración al arrancar**, solo si la base de datos nunca ha tenido datos (`meta.firstDataAt`):
   - Si hay ficheros JSON en `datos/` (versión de las Fases 0 y 1), pasan a la base de datos y se mueven a `datos/version-anterior/` con un `LEEME`. No se avisa, porque los datos siguen en el mismo sitio.
   - Si no, se buscan los datos de la versión antigua (`data/`) como en la [0005](0005-carpeta-de-datos.md).
   - Si la usuaria lo borra todo, no se vuelven a traer.
7. **Copias de seguridad** con `VACUUM INTO`, en `copias/<fecha>_<motivo>/taller.db`: una copia coherente y compactada. Antes de restaurar se comprueba la copia (`integrity_check`) y se hace otra copia «antes de restaurar». Las copias en JSON de las Fases 0 y 1 se pueden seguir restaurando. «Copiar todo a un pendrive» copia `taller.db` y las fotos.
8. **Fotos por su nombre** (D7). El campo `image` guarda solo el nombre del fichero, y la ventana lo pide como `taller-imagen://imagenes/<nombre>`. El proceso principal lo sirve desde la carpeta de imágenes y solo acepta nombres válidos, no rutas. Al traer los datos, las rutas antiguas se quedan solo con el nombre si la foto está en la carpeta de imágenes. Si la foto no está, se deja la ruta, y se sigue viendo mientras el fichero exista.

### Ventana aislada

9. **Ventana aislada** (T1, T5, [0002](0002-actualizar-angular-electron.md)): Electron 45, con `contextIsolation`, `sandbox` y sin `nodeIntegration`.
   - `preload.js` solo expone `window.taller.invoke(canal, ...)` y `window.taller.on('window-maximized', ...)`. Los canales están en `main.js`, y ninguno lee ni escribe ficheros que la ventana elija.
   - Además:
     - una política de seguridad de contenido (CSP) estricta, sin recursos de internet (se quitan los CDN de Font Awesome y Google Fonts);
     - no se abren ventanas nuevas, y los enlaces externos se abren en el navegador;
     - solo se puede abrir una copia de la app a la vez, para que no haya dos ventanas escribiendo en la misma base de datos.

## Alternativas descartadas

- **Tablas relacionadas con claves foráneas** (lo que decía la 0001). Obligaba a reescribir pantallas, servicios e importación a la vez. Además, las claves foráneas harían fallar borrados que hoy la app explica («este material se usa en 3 productos»). Se puede hacer más adelante sin perder nada: con `user_version` se migra el esquema, y SQLite puede indexar campos del JSON (`json_extract`) cuando hagan falta informes.
- **`better-sqlite3`**. Es un módulo nativo: hay que compilarlo para cada versión de Electron (con otra ABI que la del Node de los tests) y depende de `electron-builder` o `electron-rebuild`. `node:sqlite` evita todo eso, y su API síncrona es muy parecida.
- **Llevar las reglas al proceso principal** (lo que decían la 0001 y el plan). Lo importante era que cada operación se guardara entera, y eso se consigue con el conjunto de cambios sin mover ni duplicar el núcleo. Como la ventana está aislada, el proceso principal solo acepta conjuntos de cambios bien formados sobre listas conocidas. Habría que reconsiderarlo si algún día escribe otro programa o una segunda ventana.
- **Modo WAL.** Deja ficheros `-wal` y `-shm` junto a la base de datos, y alguien podría copiar solo una parte a un pendrive. Con una sola usuaria, el diario normal basta.

## Consecuencias

- Los datos ya no se pueden abrir con el Bloc de notas: hace falta un programa como DB Browser for SQLite. A cambio, una copia es un solo fichero y nunca queda a medias.
- `node:sqlite` es un módulo reciente de Node, así que su API puede cambiar entre versiones. Por eso todo el acceso está en `electron/database.js` con sus tests, y conviene pasar los tests al actualizar Electron.
- Las reglas se siguen ejecutando en el renderer. Un fallo ahí podría guardar números mal, pero cada operación se guarda entera o no se guarda, y los movimientos dejan rastro.
- Angular 14 bloqueaba las direcciones `taller-imagen:` («unsafe:»), así que las plantillas usan el pipe `imageUrl` (se mantiene con Angular 22: es el único sitio que sabe cómo se muestra una foto). La optimización `inlineCritical` de Angular está desactivada porque mete un `onload` en línea que la CSP bloquea, y la app se quedaba sin estilos. Un test E2E comprueba que todas las pantallas cargan sus estilos sin errores de CSP.
- El proceso principal solo usa módulos que trae Node, así que el paquete excluye `node_modules`: `app.asar` pasa de 99 MB a 2,6 MB, y el resto (unos 360 MB) es Electron. **Si algún día el proceso principal necesita una dependencia, hay que quitar `node_modules` de los `--ignore` del script `package`.**
- Para desarrollar hace falta Node 22.12 o superior. El binario de Electron se descarga la primera vez que se usa.
