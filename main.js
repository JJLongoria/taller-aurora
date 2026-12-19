// Proceso principal de Electron: ventana, datos (SQLite), fotos, copias de seguridad y actualizaciones.
const { app, BrowserWindow, ipcMain, dialog, screen, shell, protocol, net } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const storage = require('./electron/storage');
const { Store } = require('./electron/store');
const { startUpdates, updatesEnabled } = require('./electron/updates');
const legacyApp = require('./electron/legacy-app');
// Se carga siempre, aunque solo se use con la app instalada: si faltara en el paquete, la app no arrancaría
// y lo detectaría la prueba del paquete (tests/paquete/).
const electronUpdater = require('electron-updater');

const DEBUG = false;

const MIN_WIDTH = 1024;
const MIN_HEIGHT = 640;
const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'bmp', 'gif', 'webp', 'svg'];
const INDEX_HTML = path.join(__dirname, 'dist', 'index.html');
/** Cuánto se espera, tras abrir la ventana, para buscar la versión antigua y quitarla: no hay prisa. */
const LEGACY_APP_DELAY_MS = 3000;
/** Las fotos se muestran con direcciones `taller-imagen://imagenes/<nombre>` (ver `imageSrc` en el renderer). */
const IMAGE_SCHEME = 'taller-imagen';

protocol.registerSchemesAsPrivileged([
	{ scheme: IMAGE_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

// El mismo que «appId» en electron-builder.yml: así Windows junta la ventana con el acceso directo
// anclado en la barra de tareas, que el instalador crea con ese nombre.
if (app.isPackaged) {
	app.setAppUserModelId('es.tallerdeaurora.gestion');
}

// La ventana siempre en español, aunque Windows esté en otro idioma: así los campos numéricos
// admiten la coma decimal («2,5») y los de fecha se leen como día/mes/año (U20).
app.commandLine.appendSwitch('lang', 'es-ES');

let mainWindow;
let paths;
/** @type {Store} */
let store;
/** Resultado del arranque (datos traídos de la versión anterior, copia automática, errores) para mostrarlo en la app. */
let startup = { migration: undefined, autoBackup: undefined, errors: [] };
/** @type {ReturnType<typeof startUpdates> | undefined} solo con la app instalada */
let updates;
/**
 * Lo que se ha hecho con la versión antigua (ver electron/legacy-app.js), cuando termina.
 * @type {Promise<import('./electron/legacy-app').CleanupReport | undefined> | undefined}
 */
let legacyCleanup;
/** @type {import('./electron/legacy-app').CleanupReport | undefined} */
let legacyReport;

// Con dos ventanas abiertas a la vez, cada una guardaría encima de lo que hace la otra.
// (Las pruebas usan TALLER_DATA_DIR y abren la app varias veces, una tras otra.)
if (!process.env.TALLER_DATA_DIR && !app.requestSingleInstanceLock()) {
	app.quit();
} else {
	app.on('second-instance', () => {
		if (mainWindow) {
			if (mainWindow.isMinimized()) mainWindow.restore();
			mainWindow.focus();
		}
	});
	app.whenReady().then(() => {
		try {
			prepareStorage();
		} catch (error) {
			dialog.showErrorBox('El Taller de Aurora', `No se ha podido preparar la carpeta de datos:\n\n${error.message}`);
			app.quit();
			return;
		}
		registerImageProtocol();
		registerHandlers();
		createWindow();
		startUpdatesIfEnabled();
		startLegacyCleanup();
	});
}

app.on('window-all-closed', () => {
	app.quit();
});

app.on('will-quit', () => {
	// La versión nueva se instala sola justo después de cerrar: antes, una copia de los datos por si acaso.
	if (store && updates?.pendingVersion()) {
		try {
			store.createBackup({ reason: 'antes-de-actualizar' });
		} catch (error) {
			log('No se ha podido hacer la copia de antes de actualizar:', error);
		}
	}
	store?.close();
});

function prepareStorage() {
	const root = storage.resolveRoot({
		env: process.env,
		isPackaged: app.isPackaged,
		documentsDir: app.getPath('documents'),
		appDir: __dirname,
	});
	paths = storage.getPaths(root);
	store = new Store(paths).open();
	startup = store.start({ legacyCandidates });
	if (startup.migration) {
		log('Datos traídos de', startup.migration.from, startup.migration);
	}
}

/** Busca versiones nuevas en GitHub; las descarga y las instala al cerrar (ver electron/updates.js). */
function startUpdatesIfEnabled() {
	if (!updatesEnabled({ isPackaged: app.isPackaged, env: process.env })) {
		return;
	}
	try {
		updates = startUpdates({
			updater: electronUpdater.autoUpdater,
			onReady: (version) => {
				if (mainWindow && !mainWindow.isDestroyed()) {
					mainWindow.webContents.send('update-ready', version);
				}
			},
			log,
			feedUrl: process.env.TALLER_ACTUALIZACIONES_DESDE,
		});
	} catch (error) {
		log('No se pueden buscar actualizaciones:', error);
	}
}

/** Sitios donde puede estar la carpeta `data` de la versión antigua. */
function legacyCandidates() {
	const candidates = [
		path.join(path.dirname(process.execPath), 'data'),
		path.join(process.cwd(), 'data'),
	];
	// Donde arrancaba la versión antigua según sus accesos directos: puede estar en cualquier carpeta.
	const places = legacyAppPlaces();
	if (places) {
		try {
			candidates.push(...legacyApp.legacyDataDirs(legacySearch(places)));
		} catch (error) {
			log('No se ha podido buscar la versión antigua por sus accesos directos:', error);
		}
	}
	// La versión nueva puede estar en otra carpeta que la antigua: se buscan sus datos en los sitios habituales.
	// Solo con la app instalada y sin TALLER_DATA_DIR, para no recorrer el disco en desarrollo ni en los tests.
	if (app.isPackaged && !process.env.TALLER_DATA_DIR) {
		const bases = ['desktop', 'downloads', 'documents', 'home'].map(appPath);
		candidates.push(...storage.findDataFolders(bases, { maxDepth: 3 }));
	}
	return candidates;
}

/**
 * Dónde se busca la versión antigua (ver electron/legacy-app.js): sus accesos directos en el Escritorio y en el
 * menú Inicio, y carpetas en el Escritorio, Descargas, Documentos y la carpeta personal.
 * Solo con la app instalada y sin TALLER_DATA_DIR. Las pruebas le dicen dónde buscar con TALLER_VERSION_ANTIGUA_EN.
 * @returns {{ shortcutDirs: string[], searchDirs: string[] } | undefined}
 */
function legacyAppPlaces() {
	const testDir = process.env.TALLER_VERSION_ANTIGUA_EN;
	if (testDir) {
		return { shortcutDirs: [testDir], searchDirs: [testDir] };
	}
	if (!app.isPackaged || process.env.TALLER_DATA_DIR) {
		return undefined;
	}
	const appData = appPath('appData');
	return {
		shortcutDirs: [appPath('desktop'), appData && path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs')],
		searchDirs: ['desktop', 'downloads', 'documents', 'home'].map(appPath),
	};
}

/** @param {{ shortcutDirs: string[], searchDirs: string[] }} places */
function legacySearch(places) {
	return {
		shortcutDirs: places.shortcutDirs.filter(Boolean),
		searchDirs: places.searchDirs.filter(Boolean),
		// La app nueva y sus datos no se tocan nunca.
		protectedDirs: [path.dirname(process.execPath), __dirname, paths.root],
		readShortcut: (/** @type {string} */ file) => shell.readShortcutLink(file),
	};
}

/**
 * Busca la versión antigua y, si es seguro, la lleva a la Papelera (después de copiar sus datos a
 * `datos/app-antigua`). La ventana pregunta por el resultado con `legacyAppRemoved` para avisar.
 */
function startLegacyCleanup() {
	const places = legacyAppPlaces();
	if (!places) {
		return;
	}
	legacyCleanup = new Promise((resolve) => setTimeout(resolve, LEGACY_APP_DELAY_MS))
		.then(() => legacyApp.removeLegacyApps({
			...legacySearch(places),
			copyDir: path.join(paths.data, legacyApp.OLD_APP_COPY_FOLDER),
			trash: process.env.TALLER_VERSION_ANTIGUA_EN ? moveToTestTrash : (/** @type {string} */ file) => shell.trashItem(file),
			filesInUse: () => store.externalImages(),
			log,
		}))
		.then((report) => {
			legacyReport = report;
			log('Versión antigua:', report);
			return report;
		})
		.catch((error) => {
			log('No se ha podido quitar la versión antigua:', error);
			return undefined;
		});
}

/**
 * Solo en las pruebas (TALLER_VERSION_ANTIGUA_EN): en vez de a la Papelera de Windows, a `papelera-de-prueba`
 * dentro de la carpeta de datos.
 * @param {string} file
 */
async function moveToTestTrash(file) {
	const dir = path.join(paths.root, 'papelera-de-prueba');
	fs.mkdirSync(dir, { recursive: true });
	fs.renameSync(file, path.join(dir, `${fs.readdirSync(dir).length + 1}-${path.basename(file)}`));
}

/** @param {string} name */
function appPath(name) {
	try {
		return app.getPath(/** @type {any} */ (name));
	} catch {
		return '';
	}
}

function createWindow() {
	const { width: screenWidth, height: screenHeight } = screen.getPrimaryDisplay().workAreaSize;
	mainWindow = new BrowserWindow({
		width: Math.max(MIN_WIDTH, Math.min(1280, screenWidth)),
		height: Math.max(MIN_HEIGHT, Math.min(900, screenHeight)),
		minWidth: MIN_WIDTH,
		minHeight: MIN_HEIGHT,
		show: false,
		backgroundColor: '#212529',
		webPreferences: {
			// La ventana no tiene Node ni acceso al disco: solo lo que expone preload.js.
			preload: path.join(__dirname, 'preload.js'),
			contextIsolation: true,
			nodeIntegration: false,
			sandbox: true,
		},
		icon: path.join(__dirname, 'dist', 'assets', 'img', 'icons', 'icon.png'),
		frame: false,
	});

	mainWindow.once('ready-to-show', () => {
		if (process.env.TALLER_NO_MAXIMIZE !== '1') {
			mainWindow.maximize();
		}
		mainWindow.show();
	});
	// La app nunca abre otras ventanas ni sale de sus pantallas: los enlaces a internet se abren en el navegador.
	mainWindow.webContents.setWindowOpenHandler(({ url }) => {
		openExternalLink(url);
		return { action: 'deny' };
	});
	mainWindow.webContents.on('will-navigate', (event, url) => {
		if (!url.startsWith('file:')) {
			event.preventDefault();
			openExternalLink(url);
		}
	});
	mainWindow.on('maximize', () => mainWindow.webContents.send('window-maximized', true));
	mainWindow.on('unmaximize', () => mainWindow.webContents.send('window-maximized', false));

	// Con <base href="./"> y rutas con «#», la URL queda como «dist/#/pantalla» (sin index.html).
	// Recargar (Ctrl+R) intentaría abrir la carpeta y dejaría la ventana en blanco: se vuelve a cargar la app.
	mainWindow.webContents.on('did-fail-load', (event, code, description, url, isMainFrame) => {
		if (isMainFrame && url.startsWith('file:') && !url.split('#')[0].endsWith('index.html')) {
			loadApp(decodeURIComponent(new URL(url).hash.replace(/^#/, '')));
		}
	});

	loadApp();

	if (DEBUG) {
		mainWindow.webContents.openDevTools({ mode: 'detach' });
	}
}

/** @param {string} url */
function openExternalLink(url) {
	if (/^https?:\/\//i.test(url)) {
		shell.openExternal(url);
	}
}

/** @param {string} [route] pantalla de la app, por ejemplo «/backups» */
function loadApp(route) {
	return mainWindow.loadFile(INDEX_HTML, route ? { hash: route } : undefined);
}

/** Vuelve a cargar la app para que todas las pantallas lean los datos nuevos (tras restaurar o traer datos). */
function reloadAppSoon(route) {
	setTimeout(() => loadApp(route), 300);
}

function log(...args) {
	if (DEBUG || !app.isPackaged) {
		console.log('[taller]', ...args);
	}
}

/** Sirve las fotos de `datos/imagenes`, y nada más. */
function registerImageProtocol() {
	protocol.handle(IMAGE_SCHEME, (request) => {
		let name;
		try {
			name = decodeURIComponent(new URL(request.url).pathname.replace(/^\/+/, ''));
		} catch {
			return new Response('', { status: 400 });
		}
		const file = path.join(paths.images, name);
		if (!storage.isImageName(name) || !fs.existsSync(file)) {
			return new Response('', { status: 404 });
		}
		return net.fetch(pathToFileURL(file).toString());
	});
}

function registerHandlers() {
	// Ventana
	ipcMain.handle('minimize', () => mainWindow.minimize());
	ipcMain.handle('maximize', () => mainWindow.maximize());
	ipcMain.handle('restore', () => mainWindow.unmaximize());
	ipcMain.handle('close', () => mainWindow.close());
	ipcMain.handle('isMaximized', () => mainWindow.isMaximized());

	// Datos
	ipcMain.handle('loadCollection', (event, collection) => store.load(String(collection)));
	ipcMain.handle('saveChanges', (event, changeSet) => store.saveChanges(changeSet));
	ipcMain.handle('stockMovements', (event, materialId) => store.stockMovements(String(materialId)));

	// Información de arranque y carpeta de datos
	ipcMain.handle('getDataInfo', () => ({
		version: app.getVersion(),
		update: updates?.status(),
		hasData: store.hasData(),
		root: paths.root,
		dataDir: paths.data,
		backupsDir: paths.backups,
		migration: startup.migration,
		autoBackup: startup.autoBackup,
		errors: startup.errors,
		oldAppCopies: legacyReport?.removed.length ? path.join(paths.data, legacyApp.OLD_APP_COPY_FOLDER) : undefined,
	}));
	// Al arrancar, la ventana pregunta si se ha quitado la versión antigua, para avisar. Espera a que se sepa,
	// y solo responde a la primera pregunta: si la ventana se vuelve a cargar, no se repite el aviso.
	ipcMain.handle('legacyAppRemoved', async () => {
		const pending = legacyCleanup;
		legacyCleanup = undefined;
		const report = await pending;
		return report?.removed.length ?? 0;
	});
	ipcMain.handle('openDataFolder', () => shell.openPath(paths.root));

	// Copias de seguridad
	ipcMain.handle('listBackups', () => store.listBackups());
	ipcMain.handle('createBackup', () => store.createBackup({ reason: 'manual' }));
	ipcMain.handle('restoreBackup', (event, id) => {
		const result = store.restoreBackup(String(id));
		reloadAppSoon('/backups');
		return result;
	});
	ipcMain.handle('exportData', async () => {
		const result = await dialog.showOpenDialog(mainWindow, {
			title: 'Elige dónde guardar la copia (por ejemplo, un pendrive)',
			buttonLabel: 'Guardar la copia aquí',
			properties: ['openDirectory', 'createDirectory'],
		});
		if (result.canceled || result.filePaths.length === 0) {
			return undefined;
		}
		return store.exportData(result.filePaths[0]);
	});
	ipcMain.handle('importLegacyData', async () => {
		const result = await dialog.showOpenDialog(mainWindow, {
			title: 'Elige la carpeta de la versión antigua (o su carpeta «data»)',
			buttonLabel: 'Traer los datos de aquí',
			defaultPath: app.getPath('desktop'),
			properties: ['openDirectory'],
		});
		if (result.canceled || result.filePaths.length === 0) {
			return { canceled: true };
		}
		const imported = store.importFolder(result.filePaths[0]);
		if (!('notFound' in imported)) {
			reloadAppSoon('/backups');
		}
		return imported;
	});

	// Fotos: se guardan en datos/imagenes y en los datos solo va su nombre.
	ipcMain.handle('selectImage', async () => {
		const result = await dialog.showOpenDialog(mainWindow, {
			title: 'Elige una foto',
			defaultPath: app.getPath('pictures'),
			properties: ['openFile'],
			filters: [{ name: 'Imágenes', extensions: IMAGE_EXTENSIONS }],
		});
		if (result.canceled || result.filePaths.length === 0) {
			return undefined;
		}
		const source = result.filePaths[0];
		const name = crypto.randomUUID() + path.extname(source).toLowerCase();
		fs.copyFileSync(source, path.join(paths.images, name));
		return name;
	});
	ipcMain.handle('deleteImage', (event, name) => {
		// Solo se pueden borrar fotos de la carpeta de imágenes de la app.
		if (storage.isImageName(name)) {
			const file = path.join(paths.images, name);
			if (fs.existsSync(file)) {
				fs.unlinkSync(file);
			}
		}
	});
}
