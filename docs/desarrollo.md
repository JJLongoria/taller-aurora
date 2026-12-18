# Guía de desarrollo

## Preparar el entorno

```bash
npm ci
```

Hace falta **Node 22.12 o superior** (lo pide Electron 45).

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
| `npm run package` | Compila y genera la app para Windows en `release/`. |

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

## Empaquetar e instalar en el ordenador de tu madre

Como no se puede revisar su ordenador antes de instalar, la app busca sola los datos antiguos y, si no los encuentra, ella puede traerlos con un botón.

1. `npm run package` genera `release/El Taller de Aurora - Gestion-win32-x64/` (unos 360 MB, casi todo Electron). El paquete no incluye `node_modules`, porque el proceso principal solo usa módulos que trae Node. Si algún día necesita una dependencia, hay que quitar `node_modules` de los `--ignore` del script `package`.
2. Hazle llegar esa carpeta (comprimida en un zip, por un enlace de descarga o en un pendrive) y que la descomprima, por ejemplo, en el Escritorio. **No hace falta que borre la versión antigua.**
3. Al abrir el `.exe` nuevo por primera vez, si todavía no tiene datos guardados, la app busca una carpeta `data` de la versión antigua (con `materials.json` y similares):
   - junto al `.exe` nuevo y en la carpeta desde la que se arranca;
   - en el Escritorio, Descargas, Documentos y la carpeta personal, hasta 3 niveles por debajo (sin entrar en carpetas del sistema ni ocultas).

   Si ya había instalado una versión de las Fases 0 o 1 (con ficheros JSON en `Documentos\El Taller de Aurora\datos`), los pasa a la base de datos sin avisar y los guarda en `datos\version-anterior`.

   Si encuentra varias carpetas antiguas, elige la que tiene cambios más recientes. Copia los datos y las fotos, avisa con un mensaje y hace una copia de seguridad. La carpeta antigua no se borra: se queda con un fichero `LEEME`.
4. Si no encontró nada (o encontró una que no era), en **Copias → «¿Usabas la versión antigua de la app?» → «Traer los datos de la versión antigua...»** se elige la carpeta del programa antiguo o su carpeta `data`. Antes de traerlos se hace una copia de seguridad de lo que hubiera, para poder deshacerlo restaurándola.
5. Pídele que te diga qué pone en **Copias → «Dónde están tus datos»** y si ve sus materiales y productos.

La búsqueda automática solo se hace con la app empaquetada y sin `TALLER_DATA_DIR`, para no recorrer tu disco en desarrollo ni en los tests.

El instalador de verdad (acceso directo, icono, desinstalador) y las actualizaciones automáticas llegan en la Fase 4; como no puedes ir a su ordenador, las actualizaciones automáticas suben de prioridad.
