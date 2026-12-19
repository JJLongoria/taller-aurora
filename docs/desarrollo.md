# Guía de desarrollo

## Preparar el entorno

```bash
npm ci
```

Hace falta **Node 22.22.3 o superior (o 24.15 o superior)**, que es lo que pide Angular 22.

El binario de Electron no se descarga al instalar, sino la primera vez que se usa (`npm run electron`, los tests E2E o `npm run package`). Para descargarlo antes:

```bash
node node_modules/electron/install.js
```

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run electron` | Compila la app y la abre en Electron. No recarga sola: hay que volver a ejecutarlo tras cada cambio. |
| `npm start` | Solo en el navegador (`ng serve`). Sin Electron no hay datos: sirve para maquetar. |
| `npm run build` | Compila. Con `strict` y `strictTemplates`, también hace de comprobación de tipos. |
| `npm test` | Tests unitarios (Vitest), en `tests/unit/`. Tardan unos segundos. |
| `npm run test:watch` | Los mismos tests, repitiéndose al guardar. |
| `npm run test:e2e` | Compila y ejecuta las pruebas de extremo a extremo (Playwright + Electron real), en `tests/e2e/`. |
| `npm run capturas-ayuda` | Rehace las capturas de la ayuda (`src/assets/img/help/`) con los datos de demostración y vuelve a compilar. Ejecútalo cuando cambie una pantalla que sale en la ayuda. |
| `npm run package` | Compila y hace el instalador de Windows en `release/` (ver [Hacer el instalador](#hacer-el-instalador)). No publica nada. |
| `npm run test:paquete` | Hace el instalador y prueba la app empaquetada, también una actualización (`tests/paquete/`). |
| `npm run release` | Pasa todas las pruebas, hace el instalador y lo sube a GitHub como borrador. Necesita `GH_TOKEN` (ver [Publicar una versión nueva](#publicar-una-versión-nueva)). |

## Dónde se guardan los datos

Ver la [decisión 0005](decisiones/0005-carpeta-de-datos.md).

| Situación | Carpeta |
|---|---|
| App instalada | `Documentos\El Taller de Aurora\` |
| `npm run electron` desde el repositorio | `.dev-data/` (ignorada por git) |
| Tests, o si se quiere otra | la que indique la variable `TALLER_DATA_DIR` |

Dentro hay:

- `datos/taller.db`: la base de datos SQLite con todas las listas ([decisión 0007](decisiones/0007-sqlite-como-almacen-de-documentos.md)). Hay una tabla por lista con una fila por registro (`id` y el registro en JSON), más `stock_movements` (movimientos del almacén), `blocked_collections` (listas que no se pudieron leer) y `meta`.
- `datos/imagenes/`: las fotos. Los registros guardan solo el nombre del fichero.
- `datos/version-anterior/`: los ficheros JSON de las Fases 0 y 1, si los había, tal como estaban antes de pasarlos a la base de datos.
- `copias/<fecha>_<motivo>/taller.db`: las copias de seguridad. Las de antes de la Fase 2 son carpetas con un JSON por lista, y también se pueden restaurar.

Para ver los datos a mano, abre `taller.db` con [DB Browser for SQLite](https://sqlitebrowser.org/) (mejor en modo solo lectura y con la app cerrada), o desde Node:

```bash
node -e "const {DatabaseSync}=require('node:sqlite'); const db=new DatabaseSync('.dev-data/datos/taller.db',{readOnly:true}); console.log(db.prepare('SELECT data FROM materials').all().map(r=>JSON.parse(r.data)))"
```

Para tener datos de prueba en desarrollo, copia `tests/fixtures/legacy-data/` como `data/` en la raíz del repositorio y arranca la app con `.dev-data/` vacía: los migrará como si fueran de la versión antigua.

## Tests

- **Unitarios** (`tests/unit/`): el núcleo de negocio (`tests/unit/domain/`, con fábricas de datos en `factories.ts`), las utilidades, los servicios y el proceso principal sin Electron: `electron/database.js` (la base de datos), `electron/store.js` (arranque, migración, copias) y `electron/storage.js` (ficheros). Importan el código con rutas `src/...`, igual que la app.
  - Los tests de servicios construyen los servicios de verdad con un IPC falso en memoria (`tests/unit/services/fake-ipc.ts`), que guarda cada conjunto de cambios y puede simular fallos al guardar o listas que no se pudieron leer.
- **Extremo a extremo** (`tests/e2e/`): `datos.spec.ts` (migración, copias, ficheros dañados), `recorridos.spec.ts` (compras, producción, ventas, encargos, ajustes) y `fichas.spec.ts` (cómo se comportan las fichas, las ventanas, el inicio y la ayuda). `tests/e2e/app.ts` tiene utilidades para crear una carpeta temporal, poner datos (`seedDemoData` pone los de demostración), arrancar la app, navegar por el menú, pulsar «Nuevo...» (`clickNew`), usar las acciones de las tablas, elegir en los buscadores (`pickFromSearch`) y encontrar campos numéricos por su etiqueta (`numberInput`).
  - Ninguna pantalla debe dejar errores en la consola: cada fichero llama a `expectNoAppErrors()` al acabar cada prueba, y la que provoca uno a propósito lo permite con `allowAppErrors(/patrón/)`.
  - Para comprobar lo guardado, `readList(sandbox, 'materials')` y `readStockMovements(sandbox, id)` leen `taller.db` en modo solo lectura. `seedData` pone ficheros JSON como los de la versión anterior, que la app pasa a la base de datos al arrancar.

Las etiquetas de los formularios no están enlazadas a sus campos (salvo las casillas), así que en los tests se localizan por componente: `app-text-input[label="Nombre"] input`.

- **Capturas** (`tests/capturas/`, con su propia configuración de Playwright; `npm run test:e2e` no las ejecuta):
  - `ayuda.spec.ts` hace las capturas de la ayuda (`npm run capturas-ayuda`). Un test unitario (`tests/unit/help/`) comprueba que cada captura que usa la ayuda existe y la hace este generador.
  - `recorrido.spec.ts` hace una captura de cada pantalla, también de cada tema de la ayuda, para revisar la interfaz: `TALLER_CAPTURAS=<carpeta> npx playwright test --config tests/capturas/playwright.config.ts recorrido` (compila antes).
- **App empaquetada** (`tests/paquete/`, `npm run test:paquete`): prueba `release/win-unpacked`, que es lo que copia el instalador. Comprueba:
  - qué lleva el paquete (solo la app y `electron-updater`) y que `latest.yml` es de esta versión;
  - que la app arranca y trae los datos de la versión antigua;
  - una actualización de verdad: la app, con un servidor local que anuncia la versión 99.0.0 (`TALLER_ACTUALIZACIONES_DESDE`), la busca, la descarga, comprueba que no está dañada y avisa. La prueba cierra la app a la fuerza para que no se instale en tu ordenador.

## Hacer el instalador

`npm run package` compila y deja en `release/`:

- `Instalar-El-Taller-de-Aurora-<versión>.exe`: el instalador (unos 115 MB, casi todo Electron).
- `latest.yml` y `Instalar-...exe.blockmap`: lo que lee la app para actualizarse.
- `win-unpacked/`: la app sin instalar, que es lo que copia el instalador. Su `El Taller de Aurora.exe` se puede abrir para probar. Ojo: usa `Documentos\El Taller de Aurora` de tu ordenador, como la app instalada, salvo que pongas `TALLER_DATA_DIR`.

La configuración está en `electron-builder.yml` ([decisión 0009](decisiones/0009-instalador-y-actualizaciones.md)). De `node_modules` solo entran las `dependencies` de `package.json` (hoy solo `electron-updater`): Angular y lo demás ya van compilados en `dist/`. Si algún día el proceso principal necesita otro módulo, va en `dependencies`.

## Primera instalación en el ordenador de tu madre

Como no se puede revisar su ordenador antes, la app busca sola los datos antiguos y, si no los encuentra, ella puede traerlos con un botón.

1. Hazle llegar el instalador: el enlace al fichero `Instalar-El-Taller-de-Aurora-<versión>.exe` de la versión en GitHub (Releases), o el fichero por correo o en un pendrive. **No hace falta que borre la versión antigua.**
2. Que lo abra con doble clic. Como el instalador no está firmado, Windows avisa con «Windows protegió su PC»: tiene que pulsar **Más información** y después **Ejecutar de todas formas**. Si al descargarlo el navegador dice que no se descarga con frecuencia, hay que elegir **Conservar**. Solo pasa en la primera instalación: las versiones nuevas las descarga la propia app.
3. Se instala en unos segundos, sin preguntar nada, y se abre. Deja un acceso directo **El Taller de Aurora** en el escritorio y en el menú Inicio.
4. La primera vez, si todavía no tiene datos guardados, la app busca una carpeta `data` de la versión antigua (con `materials.json` y similares) en el Escritorio, Descargas, Documentos y la carpeta personal, hasta 3 niveles por debajo, sin entrar en carpetas del sistema ni ocultas.

   Si encuentra varias, elige la que tiene cambios más recientes. Copia los datos y las fotos, avisa con un mensaje y hace una copia de seguridad. La carpeta antigua no se borra: se queda con un fichero `LEEME`.
5. Si no encontró nada (o encontró una que no era), en **Copias → «¿Usabas la versión antigua de la app?» → «Traer los datos de la versión antigua...»** se elige la carpeta del programa antiguo o su carpeta `data`. Antes de traerlos se hace una copia de seguridad de lo que hubiera, para poder deshacerlo restaurándola.
6. Pídele que te diga qué pone en **Copias**: «Dónde están tus datos» y, abajo del todo, «Versión de la app». Y que mire si ve sus materiales y productos.
7. Cuando esté todo, que borre el acceso directo de la versión antigua, para no abrirla sin querer y apuntar cosas en ella.

La búsqueda automática solo se hace con la app empaquetada y sin `TALLER_DATA_DIR`, para no recorrer tu disco en desarrollo ni en los tests.

## Cómo le llegan las versiones nuevas

Lo hace `electron/updates.js` con `electron-updater` ([decisión 0009](decisiones/0009-instalador-y-actualizaciones.md)):

- 10 segundos después de abrir la app (y cada 4 horas si sigue abierta) mira en GitHub Releases si hay una versión mayor que la suya. Solo ve las publicadas, nunca los borradores.
- Si la hay, la descarga sola (solo las diferencias, cuando se puede), comprueba que llegó entera y le avisa: «Hay una versión nueva de la app... Se instalará sola cuando cierres la app».
- Al cerrar la app, guarda una copia `antes-de-actualizar` y se instala sola. La próxima vez que la abra ya tiene la nueva.
- Si no hay internet o algo falla, no le dice nada: lo vuelve a intentar más tarde.
- En desarrollo y en las pruebas (sin empaquetar, o con `TALLER_DATA_DIR`) no se busca nada. En la app instalada, `TALLER_SIN_ACTUALIZACIONES=1` lo desactiva.

## Publicar una versión nueva

Solo la primera vez, crea un token de GitHub para que `npm run release` pueda subir el instalador:

- GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token.
- Repository access: solo `taller-aurora`. Permissions: **Contents: Read and write**.
- Guárdalo en un sitio seguro y no lo pongas en ningún fichero del repositorio. Protege la cuenta de GitHub con verificación en dos pasos: quien pueda publicar en el repositorio puede mandarle una versión a tu madre.

Cada versión:

1. Sube el número de versión: `npm version patch --no-git-tag-version` (1.0.0 → 1.0.1; `minor` para algo más grande). La app solo se actualiza a una versión mayor que la suya.
2. Haz commit y push. Al publicar el borrador, GitHub crea la etiqueta (`v1.0.1`) en el último commit de `main`.
3. En PowerShell:

   ```powershell
   $env:GH_TOKEN = "<tu token>"
   npm run release
   ```

   Pasa los tests unitarios, los E2E y los del paquete (tarda unos minutos), hace el instalador y lo sube como borrador a GitHub, con `latest.yml` y el `.blockmap`. Si falla una prueba, no sube nada.
4. En GitHub → Releases, abre el borrador, escribe qué cambia (es para ti: ella no lo ve) y pulsa **Publish release**. A partir de ahí, la próxima vez que tu madre abra la app con internet, se la descargará.

Sin token también se puede: `npm run test:paquete` y, en una release de GitHub con la etiqueta `v<versión>`, sube a mano los tres ficheros de `release/` (el instalador, su `.blockmap` y `latest.yml`). Sin `latest.yml`, la app no se entera de que hay una versión nueva.

## Antes de dársela: prueba una actualización de verdad

Las pruebas del paquete hacen el ciclo con un servidor local, pero no prueban GitHub ni la instalación. Pruébalo una vez en tu ordenador:

1. Publica la 1.0.0 (pasos de arriba) e instálala con su instalador.
2. Publica una 1.0.1, aunque no cambie nada.
3. Abre la 1.0.0 instalada y espera: a los pocos segundos debe salir «Hay una versión nueva de la app». Cierra la app, espera un momento y vuelve a abrirla.
4. En Copias debe poner «Tienes la versión 1.0.1», y en la lista, una copia «Guardada antes de instalar una versión nueva de la app».

En tu ordenador se instala igual que en el suyo, y usa tu `Documentos\El Taller de Aurora`. Se quita desde «Aplicaciones instaladas».

## Si algo va mal

- **No le llega una versión nueva:** que mire en Copias qué versión pone. Si sigue en la antigua, mándale el instalador nuevo: instalarlo encima conserva sus datos.
- **Una versión nueva estropeó algo:** publica otra con el arreglo (con un número mayor; la app nunca vuelve a una versión anterior). Si estropeó datos, en Copias está la copia «Guardada antes de instalar una versión nueva de la app».
