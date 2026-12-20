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

Publicar no es un comando: lo hace GitHub al llegar un cambio a `main` (ver [Publicar una versión nueva](#publicar-una-versión-nueva)).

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

- **Unitarios** (`tests/unit/`): el núcleo de negocio (`tests/unit/domain/`, con fábricas de datos en `factories.ts`), las utilidades, los servicios y el proceso principal sin Electron: `electron/database.js` (la base de datos), `electron/store.js` (arranque, migración, copias) y `electron/storage.js` (ficheros). Importan el código con rutas `src/...`, igual que la app. `tests/unit/ci/` prueba el número de versión y cuándo se publica (`.github/scripts/next-version.js`), también con un repositorio git de verdad.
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
  - una actualización de verdad: la app, con un servidor local que anuncia la versión 99.0.0 (`TALLER_ACTUALIZACIONES_DESDE`), la busca, la descarga, comprueba que no está dañada y avisa. La prueba cierra la app a la fuerza para que no se instale en tu ordenador;
  - el instalador de verdad (`instalador.spec.ts`), solo en GitHub Actions: ver [Probar el instalador](#probar-el-instalador).

## Hacer el instalador

`npm run package` compila y deja en `release/`:

- `Instalar-El-Taller-de-Aurora-<versión>.exe`: el instalador (unos 115 MB, casi todo Electron).
- `latest.yml` y `Instalar-...exe.blockmap`: lo que lee la app para actualizarse.
- `win-unpacked/`: la app sin instalar, que es lo que copia el instalador. Su `El Taller de Aurora.exe` se puede abrir para probar. Ojo: usa `Documentos\El Taller de Aurora` de tu ordenador, como la app instalada, salvo que pongas `TALLER_DATA_DIR`.

La configuración está en `electron-builder.yml` ([decisión 0009](decisiones/0009-instalador-y-actualizaciones.md)). De `node_modules` solo entran las `dependencies` de `package.json` (hoy solo `electron-updater`): Angular y lo demás ya van compilados en `dist/`. Si algún día el proceso principal necesita otro módulo, va en `dependencies`.

Lo que cambiamos del instalador de electron-builder está en `build/installer.nsh`, que electron-builder incluye solo ([decisión 0013](decisiones/0013-el-instalador-no-se-queda-colgado.md)):
- mira si la app está abierta sin PowerShell, y la cierra;
- dice en su ventana lo que está haciendo;
- apunta cada paso en `instalacion.txt`, junto a `registro.txt`.

Está en el lenguaje de NSIS, y electron-builder lo compila con `-WX`: cualquier aviso es un error.

### Probar el instalador

`tests/paquete/instalador.spec.ts` instala de verdad:
- instala sin ventana;
- abre la app instalada y vuelve a instalar encima (tiene que cerrarla sola);
- desinstala;
- comprueba lo apuntado en `instalacion.txt`.

Escribe en el registro de Windows y pone accesos directos en el Escritorio y en el menú Inicio, que quita al acabar. Por eso `npm run test:paquete` solo la ejecuta en GitHub Actions, y en tu ordenador la salta.

No puedes probarla con el instalador normal: tienes la app instalada, y el instalador la quitaría (la prueba se niega). Hazlo con un instalador con otro nombre, que Windows ve como otra app:

```powershell
npm run package
npx electron-builder --win --x64 --publish never -c.appId=es.tallerdeaurora.pruebas "-c.productName=Taller de pruebas" "-c.nsis.shortcutName=Taller de pruebas" -c.extraMetadata.name=taller-pruebas "-c.extraMetadata.productName=Taller de pruebas" -c.directories.output=release/pruebas -c.nsis.artifactName=Instalar-pruebas.exe
$env:TALLER_PROBAR_INSTALADOR = '1'; $env:TALLER_INSTALADOR = "$PWD\release\pruebas\Instalar-pruebas.exe"
npx playwright test --config tests/paquete/playwright.config.ts instalador
```

Si la prueba se corta a medias, puede quedar «Taller de pruebas» instalada: se quita desde Configuración → Aplicaciones, como cualquier otra. Al volver a hacer el instalador normal, `release/pruebas/` se queda: bórrala cuando acabes.

No abras ese instalador con doble clic: al acabar abre la app sin `TALLER_DATA_DIR`, que usaría `Documentos\El Taller de Aurora` de tu ordenador y buscaría la versión antigua por tu disco.

## Primera instalación en el ordenador de tu madre

Como no se puede revisar su ordenador antes, la app busca sola los datos antiguos y, si no los encuentra, ella puede traerlos con un botón.

1. Hazle llegar el instalador: el enlace al fichero `Instalar-El-Taller-de-Aurora-<versión>.exe` de la versión en GitHub (Releases), o el fichero por correo o en un pendrive. **No hace falta que borre la versión antigua:** la app la quita sola (paso 7). Eso sí, que la cierre antes de instalar.
2. Que lo abra con doble clic. Como el instalador no está firmado, Windows avisa con «Windows protegió su PC»: tiene que pulsar **Más información** y después **Ejecutar de todas formas**. Si al descargarlo el navegador dice que no se descarga con frecuencia, hay que elegir **Conservar**. Solo pasa en la primera instalación: las versiones nuevas las descarga la propia app.
3. Se instala en unos segundos, sin preguntar nada, y se abre. Deja un acceso directo **El Taller de Aurora** en el escritorio y en el menú Inicio.
4. La primera vez, si todavía no tiene datos guardados, la app busca una carpeta `data` de la versión antigua (con `materials.json` y similares) en el Escritorio, Descargas, Documentos y la carpeta personal, hasta 3 niveles por debajo, sin entrar en carpetas del sistema ni ocultas.

   También mira dónde arrancaba la versión antigua según sus accesos directos del Escritorio y del menú Inicio, así que la encuentra aunque esté en otra carpeta.

   Si encuentra varias, elige la que tiene cambios más recientes. Copia los datos y las fotos, avisa con un mensaje y hace una copia de seguridad. La carpeta antigua se queda con un fichero `LEEME`.
5. Si no encontró nada (o encontró una que no era), en **Copias → «¿Usabas la versión antigua de la app?» → «Traer los datos de la versión antigua...»** se elige la carpeta del programa antiguo o su carpeta `data`. Antes de traerlos se hace una copia de seguridad de lo que hubiera, para poder deshacerlo restaurándola.
6. Pídele que te diga qué pone en **Copias**: «Dónde están tus datos» y, abajo del todo, «Versión de la app». Y que mire si ve sus materiales y productos.
7. Unos segundos después de abrirse, la app quita sola la versión antigua, para que no la abra sin querer y apunte cosas en ella ([decisión 0011](decisiones/0011-quitar-la-version-antigua.md), `electron/legacy-app.js`). La reconoce por su `package.json` («epoxy»), y solo la quita si sus datos ya se trajeron, no se ha usado después, no está abierta y la app nueva no muestra fotos de su carpeta.
   - Antes copia su carpeta `data` a `datos\app-antigua`. Después manda a la Papelera la carpeta y sus accesos directos del Escritorio y del menú Inicio.
   - Le avisa: «He quitado la versión antigua de la app». En Copias, «Tus datos de la versión antigua» dice dónde está la copia.
   - Si no se puede, la deja como está y lo intenta la próxima vez que abra la app. Si sigue viendo el icono viejo, mira el paso 6 con ella: puede que tuviera datos que no se trajeron.
   - Un icono anclado a la barra de tareas no se quita. Si lo pulsa, Windows dice que ya no está y ofrece quitarlo: que diga que sí.

La búsqueda automática de los datos y de la versión antigua solo se hace con la app empaquetada y sin `TALLER_DATA_DIR`, para no recorrer tu disco en desarrollo ni en los tests. Ojo: con la app instalada en tu ordenador, también manda a la Papelera las copias empaquetadas de la versión antigua que tengas en el Escritorio, Descargas o Documentos (si sus datos ya se trajeron).

## Cómo le llegan las versiones nuevas

Lo hace `electron/updates.js` con `electron-updater` ([decisión 0009](decisiones/0009-instalador-y-actualizaciones.md)):

- 10 segundos después de abrir la app (y cada 4 horas si sigue abierta) mira en GitHub Releases si hay una versión mayor que la suya. Solo ve las publicadas, nunca los borradores.
- Si la hay, la descarga sola (solo las diferencias, cuando se puede), comprueba que llegó entera y le avisa: «Hay una versión nueva de la app... Se instalará sola cuando cierres la app».
- Al cerrar la app, guarda una copia `antes-de-actualizar` y se instala sola. La próxima vez que la abra ya tiene la nueva.
- Si no hay internet o algo falla, no le dice nada: lo vuelve a intentar más tarde.
- En desarrollo y en las pruebas (sin empaquetar, o con `TALLER_DATA_DIR`) no se busca nada. En la app instalada, `TALLER_SIN_ACTUALIZACIONES=1` lo desactiva.

## Publicar una versión nueva

Lo hace GitHub Actions (`.github/workflows/ci.yml`, [decisión 0010](decisiones/0010-integracion-y-publicacion-continuas.md)). No hace falta ningún token ni ningún comando.

**En cada pull request contra `main`**, en un Windows de GitHub y con la hora de España, pasan todas las pruebas: unitarias, E2E y de la app empaquetada. El resultado sale en la propia pull request. No se publica nada.

**Cada cambio que llega a `main`**, al fusionar una pull request o al subirlo directamente:

1. pasa las mismas pruebas, ya con el número de la versión nueva;
2. si pasan, publica en GitHub Releases el instalador que acaba de probar, con su `.blockmap` y `latest.yml`, y pone la etiqueta `v<versión>` en ese commit. Si falla algo, no publica nada y GitHub te avisa por correo;
3. la próxima vez que tu madre abra la app con internet, se la descarga.

> **Desde que tu madre tenga la app instalada, lo que llega a `main` le llega a ella.** Trabaja en una rama y fusiona cuando esté listo.

El número lo pone solo `.github/scripts/next-version.js`:

- Sube el último número de la última versión publicada: 1.0.4 → 1.0.5.
- Para un salto mayor (1.1.0, 2.0.0), cambia `version` en `package.json` en el mismo cambio: se usa si es mayor que la última publicada.
- `package.json` no se actualiza en el repositorio. La versión de verdad está en las etiquetas, en GitHub Releases y en Copias de la app.

Llega a `main` sin publicarse:

- un cambio que, desde la última versión, solo toca documentos, pruebas o la integración continua (`docs/`, `tests/`, `.github/`, los `.md` de la raíz, `playwright.config.ts`, `vitest.config.mts`). Se prueba igual, pero la app sería la misma y a tu madre le saldría el aviso de versión nueva para nada;
- un commit con `[skip ci]` en el mensaje, que ni siquiera se prueba.

Lo que se decidió, y por qué, sale en el resumen de cada ejecución (pestaña **Actions** de GitHub).

Para relanzarlo a mano: **Actions → Pruebas y publicación → Run workflow**, sobre `main`. Sigue las mismas reglas.

Si fallan las pruebas en GitHub:

1. abre la ejecución en Actions y mira el paso en rojo;
2. descarga `pruebas-fallidas`, con las trazas de Playwright;
3. ábrelas con `npx playwright show-trace <fichero>.zip`.

Opcional: para que GitHub no deje fusionar una pull request con las pruebas en rojo, ve a Settings → Rules → Rulesets → New branch ruleset, sobre `main`.

- Activa «Require status checks to pass» con la comprobación **Pruebas**.
- Ponte en «Bypass list», para poder seguir subiendo directamente a `main`. Las pruebas pasan igual antes de publicar.

A mano, si algún día hiciera falta:

1. pon el número en `package.json` y ejecuta `npm run test:paquete`;
2. en GitHub → Releases, crea una versión con la etiqueta `v<versión>`;
3. sube los tres ficheros de `release/`: el instalador, su `.blockmap` y `latest.yml`. Sin `latest.yml`, la app no se entera de que hay una versión nueva.

## Antes de dársela: prueba una actualización de verdad

Las pruebas del paquete hacen el ciclo con un servidor local, pero no prueban GitHub ni la instalación. Pruébalo una vez en tu ordenador:

1. La primera vez que llega a `main` un cambio con el workflow, como no hay ninguna versión publicada, se publica la 1.0.0. Mira en Actions que acabe en verde y en Releases que esté «Versión 1.0.0». Descarga su instalador e instálala.
2. Haz que se publique una 1.0.1. Por ejemplo, cambia `version` en `package.json` a `1.0.1` y súbelo a `main`.
3. Abre la 1.0.0 instalada y espera: a los pocos segundos debe salir «Hay una versión nueva de la app». Cierra la app, espera un momento y vuelve a abrirla.
4. En Copias debe poner «Tienes la versión 1.0.1», y en la lista, una copia «Guardada antes de instalar una versión nueva de la app».

En tu ordenador se instala igual que en el suyo, y usa tu `Documentos\El Taller de Aurora`. Se quita desde «Aplicaciones instaladas».

## Si algo va mal

- **La app no se abre** ([decisión 0012](decisiones/0012-la-app-nunca-falla-en-silencio.md)):
  1. Que reinicie el ordenador y vuelva a probar. Si una app anterior se quedó colgada sin verse, así se cierra.
  2. Que abra **Documentos → El Taller de Aurora → `registro.txt`** y te lo mande, o míralo tú con **Asistencia rápida** (viene con Windows). Ahí se apunta, con la hora, hasta dónde llegó la app al arrancar: los datos, la ventana, los errores.
  3. Si no está, mira en `%APPDATA%\El Taller de Aurora\registro.txt` (Windows + R y pegar la ruta): ahí va si no pudo escribir en Documentos.
  4. Si no hay registro en ninguno de los dos sitios, la app ni siquiera llegó a arrancar: la paró Windows o un antivirus. Mira las notificaciones y la cuarentena del antivirus.
- **El instalador se queda parado** ([decisión 0013](decisiones/0013-el-instalador-no-se-queda-colgado.md)):
  1. Si la ventana dice «Copiando la app. Puede tardar unos minutos…», que espere: en un ordenador antiguo, con el antivirus revisándolo todo, la barra puede estar varios minutos quieta en la mitad.
  2. Si pasa un buen rato (un cuarto de hora), que reinicie el ordenador y vuelva a abrir el instalador. Antes de reiniciar no sirve abrirlo otra vez: mientras el primero siga abierto, el segundo solo lo pone delante.
  3. Mira **Documentos → El Taller de Aurora → `instalacion.txt`**: cada paso con su hora. La última línea dice dónde se paró, y se ve cuánto tardó cada paso.
  4. Si no existe, el instalador no llegó ni a empezar: lo paró Windows o un antivirus.
- **La versión que tiene no se abre y hay un arreglo:** la actualización automática no le llega, porque la busca la propia app. Mándale el instalador nuevo: instalarlo encima conserva sus datos.
- **Falta algo de la versión antigua:** la carpeta del programa antiguo está en la Papelera (se recupera con clic derecho → Restaurar), y una copia de su carpeta `data` en `Documentos\El Taller de Aurora\datos\app-antigua`. Desde Copias → «Traer los datos de la versión antigua...» se pueden traer otra vez, eligiendo esa carpeta.
- **No le llega una versión nueva:** que mire en Copias qué versión pone. Si sigue en la antigua, mándale el instalador nuevo: instalarlo encima conserva sus datos.
- **Una versión nueva estropeó algo:** sube el arreglo a `main` y se publica otra con un número mayor (la app nunca vuelve a una versión anterior). Si estropeó datos, en Copias está la copia «Guardada antes de instalar una versión nueva de la app».
