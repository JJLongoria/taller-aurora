# Guía de desarrollo

## Preparar el entorno

```bash
npm ci
```

### Problema conocido: Electron 20 con Node 22 o superior

Con Node 22 o superior, el instalador de Electron 20 descarga el zip pero lo **descomprime a medias**: en `node_modules/electron/dist` solo aparece `locales` y la app no arranca («Electron failed to install correctly»). Se arregla descomprimiendo a mano el zip que quedó en la caché (PowerShell):

```powershell
$zip  = Get-ChildItem "$env:LOCALAPPDATA\electron\Cache" -Recurse -Filter "electron-v20.*-win32-x64.zip" | Select-Object -First 1
$dist = "node_modules\electron\dist"
Remove-Item -Recurse -Force $dist; New-Item -ItemType Directory $dist | Out-Null
& "$env:SystemRoot\System32\tar.exe" -xf $zip.FullName -C $dist
Set-Content -NoNewline -Encoding ascii node_modules\electron\path.txt "electron.exe"
```

Esto desaparece al actualizar Electron (Fase 2, [decisión 0002](decisiones/0002-actualizar-angular-electron.md)).

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run electron` | Compila la app y la abre en Electron. No recarga sola: hay que volver a ejecutarlo tras cada cambio. |
| `npm start` | Solo en el navegador (`ng serve`). Sin Electron no hay datos: sirve para maquetar. |
| `npm run build` | Compila. Con `strict` y `strictTemplates`, también hace de comprobación de tipos. |
| `npm test` | Tests unitarios (Vitest), en `tests/unit/`. Tardan unos segundos. |
| `npm run test:watch` | Los mismos tests, repitiéndose al guardar. |
| `npm run test:e2e` | Compila y ejecuta las pruebas de extremo a extremo (Playwright + Electron real), en `tests/e2e/`. |
| `npm run package` | Compila y genera la app para Windows en `release/`. |

## Dónde se guardan los datos

Ver la [decisión 0005](decisiones/0005-carpeta-de-datos.md).

| Situación | Carpeta |
|---|---|
| App instalada | `Documentos\El Taller de Aurora\` |
| `npm run electron` desde el repositorio | `.dev-data/` (ignorada por git) |
| Tests, o si se quiere otra | la que indique la variable `TALLER_DATA_DIR` |

Dentro hay `datos/` (un JSON por lista, más `imagenes/`) y `copias/` (copias de seguridad).

Para tener datos de prueba en desarrollo, copia `tests/fixtures/legacy-data/` como `data/` en la raíz del repositorio y arranca la app con `.dev-data/` vacía: los migrará como si fueran de la versión antigua.

## Tests

- **Unitarios** (`tests/unit/`): el núcleo de negocio (`tests/unit/domain/`, con fábricas de datos en `factories.ts`), las utilidades, los servicios (con un IPC falso en memoria) y el módulo de almacenamiento (`electron/storage.js`). Importan el código con rutas `src/...`, igual que la app.
- **Extremo a extremo** (`tests/e2e/`): `datos.spec.ts` (migración, copias, ficheros dañados) y `recorridos.spec.ts` (compras, producción, ventas, encargos, ajustes). `tests/e2e/app.ts` tiene utilidades para crear una carpeta temporal, poner datos, arrancar la app, navegar por el menú, usar las acciones de las tablas, elegir en los buscadores (`pickFromSearch`) y encontrar campos numéricos por su etiqueta (`numberInput`).
- **Playwright está fijado en 1.63.0**: a partir de la 1.64 usa `Element.checkVisibility()`, que no existe en el Chromium 104 de Electron 20. Se podrá subir al actualizar Electron.

Las etiquetas de los formularios no están enlazadas a sus campos, así que en los tests se localizan por componente: `app-text-input[label="Nombre"] input`.

## Empaquetar e instalar en el ordenador de tu madre

Como no se puede revisar su ordenador antes de instalar, la app busca sola los datos antiguos y, si no los encuentra, ella puede traerlos con un botón.

1. `npm run package` genera `release/El Taller de Aurora - Gestion-win32-x64/`.
2. Hazle llegar esa carpeta (comprimida en un zip, por un enlace de descarga o en un pendrive) y que la descomprima, por ejemplo, en el Escritorio. **No hace falta que borre la versión antigua.**
3. Al abrir el `.exe` nuevo por primera vez, si la carpeta `Documentos\El Taller de Aurora\datos` está vacía, la app busca una carpeta `data` de la versión antigua (con `materials.json` y similares):
   - junto al `.exe` nuevo y en la carpeta desde la que se arranca;
   - en el Escritorio, Descargas, Documentos y la carpeta personal, hasta 3 niveles por debajo (sin entrar en carpetas del sistema ni ocultas).

   Si encuentra varias, elige la que tiene cambios más recientes. Copia los datos y las fotos, avisa con un mensaje y hace una copia de seguridad. La carpeta antigua no se borra: se queda con un fichero `LEEME`.
4. Si no encontró nada (o encontró una que no era), en **Copias → «¿Usabas la versión antigua de la app?» → «Traer los datos de la versión antigua...»** se elige la carpeta del programa antiguo o su carpeta `data`. Antes de traerlos se hace una copia de seguridad de lo que hubiera, para poder deshacerlo restaurándola.
5. Pídele que te diga qué pone en **Copias → «Dónde están tus datos»** y si ve sus materiales y productos.

La búsqueda automática solo se hace con la app empaquetada y sin `TALLER_DATA_DIR`, para no recorrer tu disco en desarrollo ni en los tests.

El instalador de verdad (acceso directo, icono, desinstalador) y las actualizaciones automáticas llegan en la Fase 4; como no puedes ir a su ordenador, las actualizaciones automáticas suben de prioridad.
