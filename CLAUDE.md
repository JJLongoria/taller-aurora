# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

"El Taller de Aurora - Gestión": a Windows desktop app for managing a small craft workshop: materials, tools, purchases, products, clients, orders and sales. It is an Angular 22 renderer inside an Electron 45 shell, with the data in SQLite. It ships as a one-click NSIS installer and updates itself from GitHub Releases. The npm package is `taller-aurora` and the product name is «El Taller de Aurora»; the Angular project in `angular.json` is still called `epoxy`. All UI text is in Spanish, so keep new user-facing strings in Spanish. The only user is the author's mother, who is not technical: keep the UI simple and the tone warm (see `docs/decisiones/0003-tono-cercano.md`).

## Project docs (`docs/`)

Plans, decisions and status live in `docs/`, written in Spanish. Read `docs/README.md` ("Dónde estamos") and `docs/plan.md` before starting work. When you finish a task, tick it in `plan.md` and update "Dónde estamos". A decision that is costly to undo gets a new numbered file in `docs/decisiones/`. Bug IDs such as D3, L1 or U5 refer to `docs/auditoria-2026-12-18.md`.

## Commands

- Node ^22.22.3 or ^24.15 is required (Angular 22; see `engines` in `package.json`). The Electron binary is downloaded on first use; `node node_modules/electron/install.js` fetches it ahead of time.
- `npm run electron`: the real way to run the app. It runs a full `ng build` (production config, `--base-href ./`) into `dist/`, then starts Electron with `--remote-debugging-port=9222`. There is no live reload: rerun the command after each change. To open DevTools automatically, set `DEBUG = true` in `main.js`.
- `npm start` (`ng serve`): runs in the browser only. Without Electron there is no `window.taller`, so `IpcService.invoke` resolves to `undefined` and every service loads no data. Use it for layout work only.
- `npm run build` / `npm run watch`: Angular build only, with the esbuild `@angular/build:application` builder. It writes straight into `dist/` (`outputPath.browser: ""`), with hashed names such as `styles-HASH.css`. `tsconfig.json` turns on `strict` and `strictTemplates`, so this is also the type check. The repo has no linter.
- `npm run package` (or `npm run dist`): builds Angular, then the NSIS installer with electron-builder (config in `electron-builder.yml`, icon in `build/icon.png`). The output goes to `release/`:
  - `Instalar-El-Taller-de-Aurora-<version>.exe`;
  - `latest.yml` and the `.blockmap`, which the updater reads;
  - `win-unpacked/`.

  Only `dependencies` go into the package's `node_modules`, and today that is just `electron-updater`. Angular and everything else the renderer uses is compiled into `dist/`, so they are `devDependencies`. If main needs a new npm module, put it in `dependencies`.

  `build/installer.nsh` (NSIS, included automatically; `docs/decisiones/0013-el-instalador-no-se-queda-colgado.md`) changes the installer and uninstaller only through electron-builder's hook macros:
  - `customCheckAppRunning` replaces electron-builder's PowerShell/WMI check, which can hang forever (electron-builder #10359), with the bundled `nsProcess` plugin: it closes the app (WM_CLOSE, then kill) and asks in Spanish only if it can't;
  - the progress window says what each step is doing;
  - every step is appended, with the time, to `instalacion.txt` (UTF-16) in the data root (`TALLER_DATA_DIR`, else `Documentos\El Taller de Aurora`).

  electron-builder compiles with `-WX`, so a function is defined only in the pass that uses it (`BUILD_UNINSTALLER` is the uninstaller pass). Never add PowerShell or `nsExec` calls to the installer.
- `npm run test:paquete`: builds the installer and runs `tests/paquete/` against `release/win-unpacked`. It checks:
  - the package contents and `latest.yml`;
  - legacy import from the packaged exe;
  - a real update download from a local server (`TALLER_ACTUALIZACIONES_DESDE`). The test kills the app instead of closing it, so the update is never installed;
  - the real installer (`instalador.spec.ts`), only with `CI` or `TALLER_PROBAR_INSTALADOR=1`. It installs silently into the sandbox (`/D=`), reinstalls with the installed app open (it must close it gracefully), uninstalls, and checks shortcuts, the registry and `instalacion.txt`. It refuses to run if the app is already installed on the machine. Locally it is run against an installer built under another name (`TALLER_INSTALADOR`; the command is in `docs/desarrollo.md`, «Probar el instalador»).
- **CI/CD** (`.github/workflows/ci.yml`, `docs/decisiones/0010-integracion-y-publicacion-continuas.md`). It runs on `windows-latest`, set to Spain's time zone, and runs `npm test`, `test:e2e` and `test:paquete`. Playwright retries once in CI.
  - On a PR against `main`: tests only.
  - On a push to `main`: the same tests, built with the next version. If they pass, a separate job with `contents: write` publishes that exact installer, its `.blockmap` and `latest.yml` with `gh release create v<version>` (`GITHUB_TOKEN`, no personal token).
  - `.github/scripts/next-version.js` (tested in `tests/unit/ci/`) picks the version and whether to publish: the highest `v*` tag plus one patch, or `package.json`'s version if that is higher. It never publishes on PRs, on commits that already have a tag, on commits older than the latest tag, or when only docs, tests or CI files changed since the latest tag.
  - The version is never bumped in the repo's `package.json`.
  - There is no `npm run release` any more, and electron-builder always runs with `--publish never`.
  - **A push to `main` reaches the author's mother's PC.** Never push, merge, tag, create releases or run the workflow; that is the user's job.
- `npm test`: Vitest unit tests in `tests/unit/`, which take a few seconds. To run one file: `npx vitest run tests/unit/path/x.test.ts`. They import app code through the `src/...` alias in `vitest.config.mts`. Domain tests build entities with the factories in `tests/unit/domain/factories.ts`. Service tests construct the real services with a fake in-memory IPC from `tests/unit/services/fake-ipc.ts` (`fakeIpc(initial, { unreadable })` records every change set and can fail saves; see `operations.service.test.ts`). Main-process tests in `tests/unit/electron/` use `node:sqlite` directly.
- `npm run test:e2e`: builds, then runs Playwright against the real Electron app (`tests/e2e/`). `tests/e2e/app.ts` has helpers that:
  - create a temp data folder (`TALLER_DATA_DIR`);
  - seed data: `seedData` writes JSON files into `datos/`, as the previous version left them, and the app imports them at startup; `seedLegacyData` puts the old `data/` folder in the cwd; `seedOldApp` puts a fake old app (`epoxy` package, dummy exe, `data/`) in `<sandbox>/Programas` with a real `.lnk` in `<sandbox>/Escritorio` (launch with `env: { TALLER_VERSION_ANTIGUA_EN: desktop }`); `seedDemoData` seeds a believable resin workshop (`tests/fixtures/demo-data.ts`, ids in `DEMO`, dates relative to today);
  - launch the app (`launchApp(sandbox, { executable?, env? })`; `executable` runs a packaged exe), drive the menu (`goTo`), the list's «Nuevo...» button (`clickNew`) and table row actions (`rowAction`);
  - pick from search inputs (`pickFromSearch`) and find number inputs by label (`numberInput`);
  - read what was saved from `taller.db`, read-only: `readList(sandbox, 'materials')` and `readStockMovements(sandbox, id)`.

  Every spec calls `expectNoAppErrors()` in `afterEach`: any console error or page exception fails the test (a test that causes one on purpose calls `allowAppErrors(/pattern/)`). The specs are `datos.spec.ts` (migration, backups, corrupt files, app version and the update notice), `recorridos.spec.ts` (business flows) and `fichas.spec.ts` (detail pages, modals, home, help).

  To run one test: `npx playwright test -g "name"` (it uses `dist/`, so build first).
- `npm run capturas-ayuda`: builds, regenerates the help screenshots in `src/assets/img/help/` from the demo data (`tests/capturas/ayuda.spec.ts`, its own Playwright config), then builds again. Rerun it when a screen shown in the help changes. `tests/unit/help/help.test.ts` fails if a screenshot the help uses is missing, isn't produced by the generator, or is no longer used. `tests/capturas/recorrido.spec.ts` captures every screen for visual review (only with `TALLER_CAPTURAS=<folder>`).
- There is no Karma/`ng test` and there are no `*.spec.ts` files under `src/`. Don't add them; tests go in `tests/`.

## Architecture

### Two processes

- **`main.js`** (the Electron main process) owns all file and database access. The logic lives in plain Node modules with no Electron imports, unit-tested in `tests/unit/electron/`:
  - `electron/database.js`: SQLite through `node:sqlite` (schema, change sets, stock movements, snapshots, backups).
  - `electron/store.js`: the `Store` class (startup migration, load/save, backups, restore, export, legacy import).
  - `electron/storage.js`: files and folders only (paths, JSON folders, legacy search, images, backup listing).
  - `electron/updates.js`: automatic updates (`docs/decisiones/0009-instalador-y-actualizaciones.md`). It receives electron-updater's `autoUpdater`:
    - checks 10 s after start and every 4 h, downloads silently and installs on quit;
    - sends `update-ready`, and `UpdatesService` shows a toast;
    - errors are only logged.

    In `will-quit`, if an update is pending, main takes an `antes-de-actualizar` backup. Updates run only when packaged. `TALLER_DATA_DIR` turns them off unless `TALLER_ACTUALIZACIONES_DESDE` gives a generic feed URL (tests only), and `TALLER_SIN_ACTUALIZACIONES=1` turns them off.
  - `electron/legacy-app.js`: removes the old hand-copied app (`docs/decisiones/0011-quitar-la-version-antigua.md`). It receives `shell.readShortcutLink` and `shell.trashItem`:
    - finds it through `.lnk` files on the Desktop and Start Menu and in folders under Desktop, Downloads, Documents and home (2 levels); it is a folder with an `.exe` and `resources/app/package.json` named `epoxy`; the new app's folders (`protectedDirs`) are never touched. Paths are compared by their real path (`fs.realpathSync.native`: long names, no links), because `.lnk` targets come back long while `TEMP` may be an 8.3 short name (`RUNNER~1` in CI);
    - removes it only if its `data` has the import `LEEME` and no data file is newer, it isn't running, and no image the new app keeps by full path (`Store.externalImages`, which throws on a blocked collection) is inside it;
    - copies `data` to `datos/app-antigua/<folder>/` first, then trashes the folder, its shortcuts and broken shortcuts to its exe.

    Main runs it 3 s after the window opens, only when packaged and without `TALLER_DATA_DIR`, logging errors only. Its `legacyDataDirs` are also legacy import candidates. `TALLER_VERSION_ANTIGUA_EN=<dir>` (tests only) searches only there and moves things to `<root>/papelera-de-prueba` instead of the Recycle Bin.
  - `electron/app-log.js` and `electron/window.js`: the app never fails silently (`docs/decisiones/0012-la-app-nunca-falla-en-silencio.md`).
    - `log()` in main writes to `registro.txt` in the data root (fallback `%APPDATA%\El Taller de Aurora`, rotated to `registro-anterior.txt` past 1 MB) from the first line of `main.js`, and echoes to the console in development. It records versions, timings, window events, renderer `console.error`, `child-process-gone`, `render-process-gone`, updates, the old-app cleanup and quitting.
    - `showWhenReady` shows the window on `ready-to-show` or after 10 s anyway; `second-instance` calls `bringToFront`, which also shows a hidden window.
    - A crashed renderer is reloaded once a minute at most; a second crash shows a Spanish dialog and quits. `uncaughtException` shows one Spanish dialog with the log path; `unhandledRejection` is only logged, so a new background promise must not rely on it to surface errors. `loadApp` catches interrupted loads.
    - Hardware acceleration is disabled. `findDataFolders` stops after 5 s (`maxMs`), because it runs before the window opens.
- **The window is isolated**: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`. `preload.js` exposes only `window.taller.invoke(channel, ...args)` and `window.taller.on(event, listener)` for the events `window-maximized` and `update-ready` (it returns an unsubscribe function). Listeners run outside Angular's zone, so wrap them in `zone.run`. `app/services/ipc.service.ts` wraps it. Never give the renderer a channel that reads or writes a path it chooses.
- `main.js` exposes these `ipcMain.handle` channels:
  - Window controls: `minimize`, `maximize`, `restore`, `close`, `isMaximized`. Main also sends a `window-maximized` event. The window is frameless (`frame: false`), and `components/title-bar` draws the controls.
  - Data: `loadCollection(name)`, `saveChanges(changeSet)`, `stockMovements(materialId)`.
  - Data folder and backups: `getDataInfo` (also the app `version`, the `update` status shown at the bottom of Copias, and `oldAppCopies` once the old app was removed), `openDataFolder`, `listBackups`, `createBackup`, `restoreBackup`, `exportData`, and `importLegacyData` (pick an old `data` folder; takes a backup first, then replaces the data). `restoreBackup` and `importLegacyData` reload the app on `/backups`.
  - Old app: `legacyAppRemoved` waits for the cleanup and returns how many were removed, only to the first call (`LegacyAppService` shows a toast).
  - Images: `selectImage` (returns the new file name) and `deleteImage(name)` (only accepts a plain image name).
- Other main-process rules: single-instance lock (skipped when `TALLER_DATA_DIR` is set, so tests can run in parallel), `setAppUserModelId` equal to the installer's `appId` (`es.tallerdeaurora.gestion`, never change it) when packaged, new windows are denied, external `http(s)` links open in the browser, and navigation away from `file:` is blocked.
- **Routing uses `#`** (`useHash: true`). Together with `<base href="./">`, the URL ends up as `dist/#/route`, without `index.html`. A plain reload would therefore fail, so main reloads through `loadApp(route)` and recovers in `did-fail-load`. Never call `webContents.reload()`.
- **CSP** (in `src/index.html`): no external resources at all, no inline scripts. Images may come from `self`, `data:`, `blob:`, `file:` and `taller-imagen:`. Because of this, Angular's `inlineCritical` CSS optimization is turned off in `angular.json` (its inline `onload` was blocked and the app lost all its styles). An e2e test visits every page and fails on CSP errors or missing styles.

### Persistence (`docs/decisiones/0007-sqlite-como-almacen-de-documentos.md`)

- The data root is `Documentos\El Taller de Aurora\` when packaged and `.dev-data/` (gitignored) in development. `TALLER_DATA_DIR` overrides both. See `docs/decisiones/0005-carpeta-de-datos.md`.
- Under the root: `datos/taller.db` (everything), `datos/imagenes/` (photos), `datos/version-anterior/` (the Phase 0/1 JSON files after import) and `copias/` (backups).
- **SQLite as a document store**: one table per collection (`materials`, `categories`, `purchases`, `tools`, `orders`, `products`, `clients`, `sales`, `settings`), each `(id TEXT PRIMARY KEY, data TEXT CHECK(json_valid(data)))`, read in insertion order. Records keep the same shape as before, so variants stay inside products and lines inside sales. Other tables: `meta` (`firstDataAt`), `blocked_collections`, `stock_movements`. Schema version in `PRAGMA user_version` (migrations in `migrate()`), `synchronous = FULL`, rollback journal (not WAL).
- **`applyChanges`** applies one change set (`{ reason?, ref?, collections: { name: { upserts, deletes } } }`) in a single `BEGIN IMMEDIATE` transaction. When a material's `quantity` changes, it records a stock movement in the same transaction: reason `alta` for a new material, else the change set's `reason`, else `ajuste`. The sum of a material's movements always equals its quantity (`stockMismatches` checks this in tests).
- **Blocked collections**: if a JSON file can't be parsed on import, that collection is stored in `blocked_collections` with its original content. `loadCollection` then throws `DataReadError`, `saveChanges` refuses any change set that touches it, and the renderer service sets `loadFailed` and refuses too. It is cleared only by restoring a backup or importing again. **Never weaken this**: it is what stops a corrupt list from being overwritten with empty data.
- **Startup** (`Store.start`), only if the database never had data (`meta.firstDataAt`):
  1. JSON files in `datos/` are imported (kind `json`, no notice to the user) and moved to `datos/version-anterior/`.
  2. If there is still no data, the legacy `data/` folder is imported (kind `legacy`) from next to the exe or the cwd. When packaged and without `TALLER_DATA_DIR`, Desktop, Downloads, Documents and home are also searched (3 levels deep, `findDataFolders`), plus the `data` folders of old apps found through their shortcuts. Images are copied and a `LEEME` is left; the import never deletes the old folder (`legacy-app.js` may trash the old app afterwards).

  Then, on every start, an automatic backup is taken. Pruning goes by reason (`KEEP_BACKUPS` in `storage.js`): the last 30 `auto` and the last 10 `antes-de-actualizar` backups are kept, and other backups are never pruned.
- `replaceData` (import and restore) empties the collections it is given that are absent from the snapshot, gives new UUIDs to missing or duplicate ids, and restores movements from a db snapshot or rebuilds them as `inicial` for JSON sources. Importing legacy data keeps `settings` (`APP_ONLY_COLLECTIONS`, which also don't count as "has data").
- Backups are `copias/<timestamp>_<reason>/taller.db`, made with `VACUUM INTO`. Restore runs `integrity_check` first and takes an `antes-de-restaurar` backup. Old JSON backup folders can still be restored. Export copies `taller.db` plus the images.
- **Images are stored by file name only** (D7). `selectImage` copies the file to `datos/imagenes/<uuid>.<ext>` and returns the name. The renderer shows it as `taller-imagen://imagenes/<name>`, a privileged scheme that main serves from the images folder only. In templates always use the `imageUrl` pipe (`src/app/pipes/image-url.pipe.ts`), in code `imageSrc()` (`src/libs/utils/image.utils.ts`). Angular 14 sanitized the custom scheme to `unsafe:`; the pipe stays as the one place that builds image URLs. Old absolute paths that weren't in the images folder are kept and shown through `file:`.
- `settings` holds one record, id `ajustes`, with the pricing settings.
- `tests/fixtures/legacy-data/` is the old sample data. It is used by the migration tests.

### Service pattern

- **`DataStoreService`** (`src/app/services/data-store.service.ts`) owns `loadCollection`/`saveChanges`:
  - `transaction(work)` runs `work` **synchronously** and saves everything it changed as one change set. Nested transactions join the outer one, and `tx.describe({ reason, ref })` sets the movement reason (first call wins). It resolves to `work`'s result, or `undefined` if not saved.
  - Saves are serialized in a queue. If a save fails (or a collection is blocked), it shows an error toast, discards what was queued after it and reloads every registered service **in place**, so the screen matches the disk.
- Each entity service in `src/app/services/` extends `BaseDataService<T>` (`base-data.service.ts`), which implements `Service<T>` from `src/libs/core/service.ts`. A service only passes `{ collection, label, numberPrefix? }`:
  - `collection` is the table name (`materials`, `purchases`...).
  - `label` is the Spanish plural used in messages.
  - `numberPrefix` gives purchases `C-`, orders `E-` and sales `V-` sequential numbers and names.
- On construction, a service registers with the store and loads its collection into `data`.
- `addOne`, `saveOne` and `removeById` change `data` in place and persist only the affected item; `saveItems(items)` persists items changed elsewhere. All return `Promise<boolean>`: on `false` the error was already shown and the list reloaded, so the caller just stops. There is no whole-list `save()` any more.
- `find(query)` matches strings by "contains" (case-insensitive) and other values with `==`, except `false`, which also matches a missing field (old data doesn't always store checkboxes such as `broken` or `obsolete`).
- IDs come from `CoreUtils.createUUID()`.
- `onLoad` fires **once**, after the first load finishes, even if it failed. Pages therefore read data directly in `ngOnInit` (for when it is already loaded) and also subscribe to `onLoad` (for a cold start).
- `SettingsService` exposes `pricing` (contingency % and markup, default 10 % and ×3). `ProductService` computes cost, estimated cost and suggested price (PVP) through the domain layer with those settings.
- `StockMovementService.forMaterial(id)` reads the movement history (shown on the material page).

### Business rules live in `src/libs/domain/`

Pure functions with no Angular or Electron imports, tested in `tests/unit/domain/`. They never mutate their input: they return the changes to apply. The rules (what is recomputed from history and what is incremental) are in `docs/decisiones/0006-reglas-de-stock-precios-y-ventas.md`.

| File | What it holds |
|---|---|
| `units.ts` | Units (`g l u m m2`), `SCALES` (kg, ml, cm...) and `COMMON_SCALES` (the only ones offered in forms), purchase modes (`g/u`...; legacy `u/m` is normalized to `m/u`; `purchaseModeFor` picks one from the unit and how many materials), `toBaseQuantity`, `formatQuantity`, `formatUnitPrice`. |
| `purchases.ts` | Unit price of a purchase, stock delta between two versions of a purchase (create, edit, delete), material low/high price from purchase history, `initialUnitPrice` (a new material's price before any purchase), `validatePurchase`. |
| `pricing.ts` | Variant cost (`highPrice × quantity` + tool use cost), estimated cost, suggested price, `PricingSettings`. Reports missing materials and tools. `pricingHelp(settings)` gives the «?» texts with the current numbers. |
| `production.ts`, `stock.ts` | `planProduction` (stock never below 0, shortfalls, tool uses, `unitsProduced`), `needsRestock`. |
| `sales.ts` | `unitsSold` recomputed from all sales plus paid orders; sale line profit and totals. |
| `stock-movements.ts` | `StockMovement`, `describeStockMovement` (Spanish text per reason), `formatStockDelta`. |
| `summary.ts`, `dates.ts` | Home summary (totals and `thisMonth`), `firstSteps` for the empty app. Dates compare as calendar days (dates saved at UTC midnight are date-only); `sameMonth`. |
| `search.ts` | `matchesSearch`: list search ignoring accents and case. |
| `clients.ts` | Client kinds and sources (Spanish labels), birthdays (`daysUntilBirthday`, `upcomingBirthdays` for the home, 29 Feb → 28 Feb in non-leap years), `instagramUser`/`instagramUrl`, `normalizeTaxId`, `provinceFromPostalCode` (Spanish postal codes), `clientSearchText`, `clientOrdersSummary`. |
| `numbers.ts` | `roundTo`, `roundMoney`, `roundQuantity`, `firstValue`, `formatMoney`. |

**`OperationsService`** (`src/app/services/operations.service.ts`) is the only place that applies cross-entity changes: `savePurchase`/`deletePurchase`, `planProduction`/`registerProduction`, `saveSale`/`deleteSale`, `saveOrder`/`deleteOrder`/`deliverOrder`, `syncUnitsSold` (also run once at startup from `AppComponent`), and `productsUsingMaterial`/`productsUsingTool`.
- Each operation is **one `store.transaction`** with its stock reason and reference (`compra`, `compra-borrada`, `produccion`, `encargo`).
- Operations are async and resolve to `undefined` when nothing was saved. Callers must `await` them and stop (keep the modal or page open, skip the success toast) on `undefined`.
- Pages and modals must not change `quantity`, `lowPrice`/`highPrice`, `uses`, `unitsProduced` or `unitsSold` themselves.
- Changes are applied **in place** on the objects held by the services, because open pages keep references to them. Detail pages for purchases, materials, sales and orders edit a clone and save it through the service.

**Select inputs return strings** after user input but arrays after `setValue([x])`. Read them with `firstValue()`, never with `value[0]`: that returns the first letter of a string (it was a real bug).

`src/libs/utils/constants.utils.ts` keeps the UI labels (`MATERIAL_PRICE_CALCULATION`, `PURCHASE_PRICE_CALCULATION`) and re-exports `SCALES` from the domain.

### Angular structure

- **One `AppModule`.** There are no standalone components and no lazy loading. Every new component (and pipe) must be added to `declarations` in `src/app/app.module.ts`.
- **Every component declares `standalone: false` and `changeDetection: ChangeDetectionStrategy.Eager`.** Angular 22 defaults to standalone and `OnPush`, and this app changes data in place, so a new component without `Eager` would not refresh. zone.js is kept (`provideZoneChangeDetection()` in `src/main.ts`).
- **Templates use built-in control flow**: `@if` and `@for` with `track`. Don't use `*ngIf` or `*ngFor`.
- **Routes** (`src/app/app.routing.ts`): each entity has a list route (`/materials`) and detail routes (`/material/:action` and `/material/:action/:id`). `action` is `new`, `edit` or `view`, and detail pages read it from `activatedRoute.snapshot.paramMap`. `/help` has its own child routes, and its screenshots are in `src/assets/img/help/`.
- **`app/base/`**: shared base pieces.
  - `InputComponent`: the form-input base class that the classes in `app/inputs/` extend. Inputs take a `[control]` FormControl as an `@Input` instead of implementing `ControlValueAccessor`. Their `help` input shows a «?» (`app-help-tip`).
  - `ModalComponent`: wraps `NgbModal` with a static backdrop and Esc disabled. If the parent listens to `(closeRequest)`, the × emits it instead of dismissing (so the modal can ask before losing changes).
  - `PageComponent`: a page layout wrapper. `help="materials"` adds a «¿Cómo funciona?» link to `/help/materials`.
  - `detail-page/`: what every detail page shares (`docs/decisiones/0008-fichas-ventanas-y-ayuda.md`):
    - `DetailPage`, the base class of the seven detail pages: action from the route, `isViewAction`..., `canLeave()`, `back()`, `formIsReady()`, `afterSave()`.
    - `unsavedChangesGuard`, a functional `CanDeactivateFn` (`canDeactivate` on every detail route and on `/settings`): asks before leaving with unsaved changes. Any `LeavablePage` (with `canLeave()`) works.
    - `form-check.ts`: `formIsReady(form, root, notifications)` (Save is never disabled: it says which fields are missing and focuses the first; modals use it too) and `confirmLeaveWithoutSaving`.
    - `FreshPageStrategy`: a route is reused only with the same config and params, so going from one detail page to another of the same type loads the new one.
- **Dialogs and toasts**: use `NotificationService`.
  - `confirm({ ..., cancelLabel: 'Cancelar' })` asks for confirmation; Cancel rejects the promise. Use `confirm`, not `alert`, for anything destructive.
  - `error/success/info({ header, message, persistent?, link? })` shows a toast.
- **Modals**: each modal component's template wraps `<app-modal #modal>` and exposes `open(mode, ...)`, which returns the `NgbModalRef.result` promise. Parent components get the modal through `@ViewChild` and `await` it.
  - **One modal at a time** (U29): a modal never opens another modal. It closes and tells its opener what to do next (`VariantModalResult.next` from the variant modal), or the opener navigates (a new sale opens prefilled with `/sale/new?product=&variant=`). Only confirmation dialogs may appear on top. Viewer modals swallow their own dismissal.
- **Types and helpers**: entity types are in `src/libs/types/`. Each `I<Entity>Input` makes some fields optional using `PartialBy`. Static helpers (`CoreUtils`, `MathUtils`, `StrUtils`, `DateUtils`) are in `src/libs/utils/`. Imports use absolute paths like `src/...` (`paths` in `tsconfig.json`, with the same alias in `vitest.config.mts`).
- **Styling**: Bootstrap 5 and ng-bootstrap. Fonts are system fonts; don't add CDN links (the CSP blocks them). The production build fails if any one component's CSS is over 8 kB.
  - Bootstrap 5 is CSS only: there is no jQuery and no Bootstrap JS, so use ng-bootstrap 21 components. ng-bootstrap needs `@popperjs/core` and `@angular/localize`; `src/polyfills.ts` loads `@angular/localize/init` together with zone.js.
  - `angular.json` loads Bootstrap's CSS **before** `src/styles.css`, so the app's rules win. The root font is 16 px (U32); use `rem`. Links use a light blue (`--bs-link-color` in `:root`) that reads on the dark background.
  - Global classes: `ficha` (a detail page or modal in view mode: reads like a record card, empty fields show «—» through `shows-dash`), `required-mark`, `field-error`, `check-cell` (a checkbox in a row of fields), `text-secondary-light` (secondary text with enough contrast), `help-topic` and `help-note` (help pages).
- **Select inputs** (`app-select-input`) render two `<select>`s, one for `multiple`: binding `[multiple]` made Angular use the multiple-select accessor for every select, and a value that wasn't an array showed the first option. The single select accepts a string or a one-element array.
  - `firstValueLabel` adds an empty option whose value is `''`, not `null`: with `null`, no option would be selected. It can change at run time, for example to `'—'` when viewing.
  - Without `firstValueLabel`, an empty control gets the first option, but only from `ngOnInit` on, so the order of the inputs in the template doesn't matter.
  - `ariaLabel` names a select that has no visible label of its own, such as the day and month of a birthday.
- **Locale**: main sets `lang es-ES`, so number inputs accept a decimal comma.
- **Header menu**: the sections are in `components/header/header-menu.ts` (`MAIN_MENU`, `SECONDARY_MENU`, `sectionOf(url)`), plain TS so Vitest can test them.
- **Help** (`pages/help/`): the topics, their order and groups are in `help-topics.ts`; each topic is a component under `pages/help/pages/` whose template is one `<article class="help-topic">` (never an `<app-page>`), routed as a child of `/help`. A new screen gets `help="<topic>"` on its `app-page`; screenshots come from `npm run capturas-ayuda`. Use `<app-help-tip text="...">` for a «?» outside a field.

### Adding a new persisted entity

1. Add an interface in `src/libs/types/`.
2. Add the name to `COLLECTION_NAMES` in `electron/database.js` and to `COLLECTIONS` in `electron/storage.js`, add a schema migration (bump `SCHEMA_VERSION` and create the table in a new `if (version < N)` step in `migrate()`, because existing databases skip step 1, which builds the tables from `COLLECTION_NAMES`), and add it to `APP_ONLY_COLLECTIONS` if the old app version didn't have it.
3. Add a service that extends `BaseDataService<T>` with `{ collection, label }`.
4. Add list and detail pages, plus their routes in `app.routing.ts`. The detail page extends `DetailPage` and its routes get `canDeactivate: [unsavedChangesGuard]`. Link both pages to a help topic (`help` on `app-page`).
5. Declare everything in `app.module.ts`.
