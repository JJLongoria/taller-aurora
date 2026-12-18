# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

"El Taller de Aurora - Gestión": a Windows desktop app for managing a small craft workshop: materials, tools, purchases, products, clients, orders and sales. It is an Angular 14 renderer inside an Electron 20 shell. The npm package is called `epoxy`. All UI text is in Spanish, so keep new user-facing strings in Spanish. The only user is the author's mother, who is not technical: keep the UI simple and the tone warm (see `docs/decisiones/0003-tono-cercano.md`).

## Project docs (`docs/`)

Plans, decisions and status live in `docs/`, written in Spanish. Read `docs/README.md` ("Dónde estamos") and `docs/plan.md` before starting work. When you finish a task, tick it in `plan.md` and update "Dónde estamos". A decision that is costly to undo gets a new numbered file in `docs/decisiones/`. Bug IDs such as D3, L1 or U5 refer to `docs/auditoria-2026-12-18.md`.

## Commands

- `npm run electron`: the real way to run the app. It runs a full `ng build` (production config, `--base-href ./`) into `dist/`, then starts Electron with `--remote-debugging-port=9222`. There is no live reload: `electron-reload` is a dependency but `main.js` never loads it. Rerun the command after each change. To open DevTools automatically, set `DEBUG = true` in `main.js`.
- `npm start` (`ng serve`): runs in the browser only. Without Electron, `IpcService.invoke` resolves to `undefined`, so every service loads no data. Use it for layout work only.
- `npm run build` / `npm run watch`: Angular build only. `tsconfig.json` turns on `strict` and `strictTemplates`, so this is also the type check. The repo has no linter.
- `npm run package` (or `npm run dist`): builds Angular, then the Windows x64 app into `release/` with `@electron/packager` (asar).
- `npm test`: Vitest unit tests in `tests/unit/`, which take a few seconds. To run one file: `npx vitest run tests/unit/path/x.test.ts`. They import app code through the `src/...` alias in `vitest.config.mts`. Domain tests build entities with the factories in `tests/unit/domain/factories.ts`. Service tests construct the real services with a fake in-memory IPC (see `tests/unit/services/operations.service.test.ts`).
- `npm run test:e2e`: builds, then runs Playwright against the real Electron app (`tests/e2e/`). `tests/e2e/app.ts` has helpers that create a temp data folder (`TALLER_DATA_DIR`), seed data, launch the app, drive the menu and table row actions, pick from search inputs (`pickFromSearch`) and find number inputs by label (`numberInput`). To run one test: `npx playwright test -g "name"` (it uses `dist/`, so build first).
- **Playwright is pinned to 1.63.0.** 1.64 and later call `Element.checkVisibility()`, which Electron 20's Chromium 104 lacks.
- **Known setup issue:** with Node 22 or later, `npm ci` extracts the Electron 20 zip only partly, and `node_modules/electron/dist` holds nothing but `locales`. `docs/desarrollo.md` has the PowerShell fix.
- There is no Karma/`ng test` and there are no `*.spec.ts` files. Don't add them; tests go in `tests/`.

## Architecture

### Two processes

- **`main.js`** (the Electron main process) owns all file access. The storage logic is in **`electron/storage.js`**: plain Node with no Electron imports, unit-tested in `tests/unit/electron/`. `main.js` exposes these `ipcMain.handle` channels:
  - Window controls: `minimize`, `maximize`, `restore`, `close`, `isMaximized`. Main also sends a `window-maximized` event. The window is frameless (`frame: false`), and `components/title-bar` draws the controls.
  - One `load<Entity>` / `save<Entity>` pair per collection, generated from `CHANNEL_NAMES`.
  - Data and backups: `getDataInfo`, `openDataFolder`, `listBackups`, `createBackup`, `restoreBackup`, `exportData`, and `importLegacyData` (pick an old `data` folder; takes a backup first, then replaces the data).
  - `selectImage`, and `deleteFile`, which only deletes files inside the images folder.
- **Routing uses `#`** (`useHash: true`). Together with `<base href="./">`, the URL ends up as `dist/#/route`, without `index.html`. A plain reload would therefore fail, so main reloads through `loadApp(route)` and recovers in `did-fail-load`. Never call `webContents.reload()`.
- **Renderer**: runs with `nodeIntegration: true` and `contextIsolation: false`. `app/services/ipc.service.ts` gets `ipcRenderer` through `window.require('electron')`. All persistence goes through `ipcService.invoke(channel, ...)`. There is no HTTP backend.

### Persistence

- The data root is `Documentos\El Taller de Aurora\` when packaged and `.dev-data/` (gitignored) in development. `TALLER_DATA_DIR` overrides both. See `docs/decisiones/0005-carpeta-de-datos.md`.
- Under the root, `datos/<entity>.json` holds one JSON array per entity, `datos/imagenes/` holds the images and `copias/` holds the backups.
- Every save rewrites the whole file **atomically** (a temp file, then a rename).
- If a file exists but can't be parsed, `readCollection` throws `DataReadError` and never returns `[]`. Main then refuses to save that collection for the rest of the session, and the renderer service sets `loadFailed` and refuses too. **Never weaken this**: it is what stops a corrupt file from being overwritten with empty data.
- At startup, if `datos/` is empty, main migrates the legacy `data/` folder from next to the exe or from the cwd. When packaged and without `TALLER_DATA_DIR`, it also searches Desktop, Downloads, Documents and home (3 levels deep) with `findDataFolders`. It copies the data, rewrites image paths and leaves a `LEEME` file, but never deletes the old folder. Then, on every start, it takes an automatic backup and keeps the last 30 (other backups are never pruned).
- `settings.json` (one record, id `ajustes`) holds the pricing settings. It is in `APP_ONLY_COLLECTIONS`: it doesn't count as "has data" and importing legacy data doesn't delete it.
- `selectImage` copies the chosen file to `datos/imagenes/<uuid>.<ext>` and returns an **absolute** path, which goes into the entity's `image` field.
- Variants are stored inside each product in `products.json`.
- `tests/fixtures/legacy-data/` is the old sample data. It is used by the migration tests.
- The move to SQLite is decided (`docs/decisiones/0001-sqlite.md`, Phase 2) but not done yet.

### Service pattern

- Each entity service in `src/app/services/` extends `BaseDataService<T>` (`base-data.service.ts`), which implements `Service<T>` from `src/libs/core/service.ts`. A service only passes `{ channel, label, numberPrefix? }`:
  - `channel` picks the IPC pair (`loadMaterials`/`saveMaterials`).
  - `label` is the Spanish plural used in messages.
  - `numberPrefix` gives purchases `C-`, orders `E-` and sales `V-` sequential numbers and names.
- On construction, a service calls `load<Entity>` and keeps the result in memory in `data`.
- Every create, update or delete changes `data` and then calls `save()`. `save()` returns `Promise<boolean>` and shows a persistent error toast if it fails.
- IDs come from `CoreUtils.createUUID()`.
- `onLoad` fires **once**, after the first load finishes, even if it failed. Pages therefore read data directly in `ngOnInit` (for when it is already loaded) and also subscribe to `onLoad` (for a cold start).
- `SettingsService` exposes `pricing` (contingency % and markup, default 10 % and ×3). `ProductService` computes cost, estimated cost and suggested price (PVP) through the domain layer with those settings.

### Business rules live in `src/libs/domain/`

Pure functions with no Angular or Electron imports, tested in `tests/unit/domain/`. They never mutate their input: they return the changes to apply. The rules (what is recomputed from history and what is incremental) are in `docs/decisiones/0006-reglas-de-stock-precios-y-ventas.md`.

| File | What it holds |
|---|---|
| `units.ts` | Units (`g l u m m2`), `SCALES` (kg, ml, cm...), purchase modes (`g/u`...; legacy `u/m` is normalized to `m/u`), `toBaseQuantity`, `formatQuantity`. |
| `purchases.ts` | Unit price of a purchase, stock delta between two versions of a purchase (create, edit, delete), material low/high price from purchase history, `validatePurchase`. |
| `pricing.ts` | Variant cost (`highPrice × quantity` + tool use cost), estimated cost, suggested price, `PricingSettings`. Reports missing materials and tools. |
| `production.ts`, `stock.ts` | `planProduction` (stock never below 0, shortfalls, tool uses, `unitsProduced`), `needsRestock`. |
| `sales.ts` | `unitsSold` recomputed from all sales plus paid orders; sale line profit and totals. |
| `summary.ts`, `dates.ts` | Home summary. Dates compare as calendar days (dates saved at UTC midnight are date-only). |
| `numbers.ts` | `roundTo`, `roundMoney`, `roundQuantity`, `firstValue`, `formatMoney`. |

**`OperationsService`** (`src/app/services/operations.service.ts`) is the only place that applies cross-entity changes: `savePurchase`/`deletePurchase`, `planProduction`/`registerProduction`, `saveSale`/`deleteSale`, `saveOrder`/`deleteOrder`/`deliverOrder`, `syncUnitsSold` (also run once at startup from `AppComponent`), and `productsUsingMaterial`/`productsUsingTool`. Pages and modals call it and must not change `quantity`, `lowPrice`/`highPrice`, `uses`, `unitsProduced` or `unitsSold` themselves. It applies changes **in place** on the objects held by the services, because open pages keep references to them. Detail pages for purchases, materials, sales and orders edit a clone and save it through the service.

**Select inputs return strings** after user input but arrays after `setValue([x])`. Read them with `firstValue()`, never with `value[0]`: that returns the first letter of a string (it was a real bug).

`src/libs/utils/constants.utils.ts` keeps the UI labels (`MATERIAL_PRICE_CALCULATION`, `PURCHASE_PRICE_CALCULATION`) and re-exports `SCALES` from the domain.

### Angular structure

- **One `AppModule`.** There are no standalone components and no lazy loading. Every new component must be added to `declarations` in `src/app/app.module.ts`.
- **Routes** (`src/app/app.routing.ts`): each entity has a list route (`/materials`) and detail routes (`/material/:action` and `/material/:action/:id`). `action` is `new`, `edit` or `view`, and detail pages read it from `activatedRoute.snapshot.paramMap`. `/help` has its own child routes, and its screenshots are in `src/assets/img/help/`.
- **`app/base/`**: shared base pieces.
  - `InputComponent`: the form-input base class that the classes in `app/inputs/` extend. Inputs take a `[control]` FormControl as an `@Input` instead of implementing `ControlValueAccessor`.
  - `ModalComponent`: wraps `NgbModal` with a static backdrop and Esc disabled.
  - `PageComponent`: a page layout wrapper.
- **Dialogs and toasts**: use `NotificationService`.
  - `confirm({ ..., cancelLabel: 'Cancelar' })` asks for confirmation; Cancel rejects the promise. Use `confirm`, not `alert`, for anything destructive.
  - `error/success/info({ header, message, persistent?, link? })` shows a toast.
- **Modals**: each modal component's template wraps `<app-modal #modal>` and exposes `open(mode, ...)`, which returns the `NgbModalRef.result` promise. Parent components get the modal through `@ViewChild` and `await` it.
- **Types and helpers**: entity types are in `src/libs/types/`. Each `I<Entity>Input` makes some fields optional using `PartialBy`. Static helpers (`CoreUtils`, `MathUtils`, `StrUtils`, `DateUtils`) are in `src/libs/utils/`. Imports use absolute paths like `src/...`.
- **Styling**: Bootstrap 5 and ng-bootstrap. jQuery and the Bootstrap JS bundle are loaded through `scripts` in `angular.json`. The production build fails if any one component's CSS is over 8 kB.

### Adding a new persisted entity

1. Add an interface in `src/libs/types/`.
2. Add the file to `COLLECTIONS` in `electron/storage.js` and the channel name to `CHANNEL_NAMES` in `main.js`. If the old app version didn't have it, add it to `APP_ONLY_COLLECTIONS` too.
3. Add a service that extends `BaseDataService<T>`.
4. Add list and detail pages, plus their routes in `app.routing.ts`.
5. Declare everything in `app.module.ts`.
