// Proceso principal de Electron: ventana, acceso a disco y copias de seguridad.
const { app, BrowserWindow, ipcMain, dialog, screen, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const storage = require('./electron/storage');

const DEBUG = false;

const MIN_WIDTH = 1024;
const MIN_HEIGHT = 640;
const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'bmp', 'gif', 'webp', 'svg'];
const INDEX_HTML = path.join(__dirname, 'dist', 'index.html');

/** Nombre de la colección → nombre usado en los canales IPC (`loadMaterials`, `saveMaterials`...). */
const CHANNEL_NAMES = {
	materials: 'Materials',
	categories: 'Categories',
	purchases: 'Purchases',
	tools: 'Tools',
	orders: 'Orders',
	products: 'Products',
	clients: 'Clients',
	sales: 'Sales',
	settings: 'Settings',
};

let mainWindow;
let paths;
/** Resultado del arranque (migración, copia automática, errores) para mostrarlo en la app. */
const startup = { migration: undefined, autoBackup: undefined, errors: [] };
/** Colecciones que no se han podido leer en esta sesión: no se permite sobrescribirlas. */
const unreadable = new Set();

function prepareStorage() {
	const root = storage.resolveRoot({
		env: process.env,
		isPackaged: app.isPackaged,
		documentsDir: app.getPath('documents'),
		appDir: __dirname,
	});
	paths = storage.getPaths(root);
	storage.ensureDirs(paths);

	if (!storage.hasData(paths)) {
		const candidates = [
			path.join(path.dirname(process.execPath), 'data'),
			path.join(process.cwd(), 'data'),
		];
		// La versión nueva puede estar en otra carpeta que la antigua: se buscan sus datos en los sitios habituales.
		// Solo con la app instalada y sin TALLER_DATA_DIR, para no recorrer el disco en desarrollo ni en los tests.
		if (app.isPackaged && !process.env.TALLER_DATA_DIR) {
			const bases = ['desktop', 'downloads', 'documents', 'home'].map((name) => {
				try { return app.getPath(name); } catch { return ''; }
			});
			candidates.push(...storage.findDataFolders(bases, { maxDepth: 3 }));
		}
		const legacy = storage.findLegacyDataDir(candidates, paths);
		if (legacy) {
			try {
				startup.migration = storage.migrateLegacyData(paths, legacy);
				log('Datos migrados desde', legacy, startup.migration);
			} catch (error) {
				startup.errors.push(`No se han podido traer los datos de ${legacy}: ${error.message}`);
			}
		}
	}

	try {
		startup.autoBackup = storage.createBackup(paths, { reason: 'auto' });
	} catch (error) {
		startup.errors.push(`No se ha podido hacer la copia de seguridad automática: ${error.message}`);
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
			nodeIntegration: true,
			contextIsolation: false,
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

/** @param {string} [route] pantalla de la app, por ejemplo «/backups» */
function loadApp(route) {
	return mainWindow.loadFile(INDEX_HTML, route ? { hash: route } : undefined);
}

function log(...args) {
	if (DEBUG || !app.isPackaged) {
		console.log('[taller]', ...args);
	}
}

app.whenReady().then(() => {
	try {
		prepareStorage();
	} catch (error) {
		dialog.showErrorBox('El Taller de Aurora', `No se ha podido preparar la carpeta de datos:\n\n${error.message}`);
		app.quit();
		return;
	}
	registerHandlers();
	createWindow();
});

app.on('window-all-closed', () => {
	app.quit();
});

function registerHandlers() {
	// Ventana
	ipcMain.handle('minimize', () => mainWindow.minimize());
	ipcMain.handle('maximize', () => mainWindow.maximize());
	ipcMain.handle('restore', () => mainWindow.unmaximize());
	ipcMain.handle('close', () => mainWindow.close());
	ipcMain.handle('isMaximized', () => mainWindow.isMaximized());

	// Datos: un par load/save por colección
	for (const [collection, channel] of Object.entries(CHANNEL_NAMES)) {
		ipcMain.handle(`load${channel}`, () => {
			try {
				const items = storage.readCollection(paths, collection);
				unreadable.delete(collection);
				return items;
			} catch (error) {
				unreadable.add(collection);
				log(error.message);
				throw error;
			}
		});
		ipcMain.handle(`save${channel}`, (event, items) => {
			if (unreadable.has(collection)) {
				throw new Error(`No se guarda ${collection} porque no se pudo leer al arrancar (para no perder datos).`);
			}
			storage.writeCollection(paths, collection, items);
		});
	}

	// Información de arranque y carpeta de datos
	ipcMain.handle('getDataInfo', () => ({
		hasData: storage.hasData(paths),
		root: paths.root,
		dataDir: paths.data,
		backupsDir: paths.backups,
		migration: startup.migration,
		autoBackup: startup.autoBackup,
		errors: startup.errors,
	}));
	ipcMain.handle('openDataFolder', () => shell.openPath(paths.root));

	// Copias de seguridad
	ipcMain.handle('listBackups', () => storage.listBackups(paths));
	ipcMain.handle('createBackup', () => storage.createBackup(paths, { reason: 'manual' }));
	ipcMain.handle('restoreBackup', (event, id) => {
		const result = storage.restoreBackup(paths, String(id));
		unreadable.clear();
		// Volver a cargar la app para que todas las pantallas lean los datos restaurados.
		setTimeout(() => loadApp('/backups'), 300);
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
		return storage.exportData(paths, result.filePaths[0]);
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
		const legacyDir = storage.resolveLegacyDataDir(result.filePaths[0]);
		if (!legacyDir) {
			return { notFound: true, folder: result.filePaths[0] };
		}
		const safetyBackup = storage.createBackup(paths, { reason: 'antes-de-importar' });
		const report = storage.migrateLegacyData(paths, legacyDir, { replace: true });
		unreadable.clear();
		setTimeout(() => loadApp('/backups'), 300);
		return { report, safetyBackup };
	});

	// Imágenes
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
		const target = path.join(paths.images, crypto.randomUUID() + path.extname(source).toLowerCase());
		fs.copyFileSync(source, target);
		return storage.toForwardSlashes(target);
	});
	ipcMain.handle('deleteFile', (event, file) => {
		// Solo se pueden borrar fotos de la carpeta de imágenes de la app.
		if (typeof file === 'string' && file && storage.isInside(file, paths.images) && fs.existsSync(file)) {
			fs.unlinkSync(file);
		}
	});
}
