import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BaseDataService, DataServiceOptions } from 'src/app/services/base-data.service';

interface Item {
  id: string;
  name: string;
  number?: number;
  price?: number;
}

/** IPC falso: guarda en memoria lo que se envía. `loadResult` puede ser un valor o un error. */
function fakeIpc(loadResult: unknown = []) {
  const saved: unknown[] = [];
  const ipc = {
    saved,
    failSave: false,
    invoke: vi.fn((channel: string, ...args: unknown[]) => {
      if (channel.startsWith('load')) {
        return loadResult instanceof Error ? Promise.reject(loadResult) : Promise.resolve(loadResult);
      }
      if (ipc.failSave) {
        return Promise.reject(new Error('disco lleno'));
      }
      saved.push(JSON.parse(JSON.stringify(args[0])));
      return Promise.resolve();
    }),
  };
  return ipc;
}

function fakeNotifications() {
  return { error: vi.fn(), success: vi.fn(), info: vi.fn() };
}

class ItemService extends BaseDataService<Item> {
  constructor(ipc: unknown, notifications: unknown, options: Partial<DataServiceOptions> = {}) {
    super(ipc as any, notifications as any, { channel: 'Items', label: 'cosas', ...options });
  }
}

async function loaded(service: ItemService) {
  if (!service.isDataLoaded) {
    await new Promise((resolve) => service.onLoad.subscribe(resolve));
  }
  return service;
}

const ITEMS: Item[] = [
  { id: 'a', name: 'Resina epoxi', price: 10 },
  { id: 'b', name: 'Mica dorada', price: 2 },
  { id: 'c', name: 'Pigmento azul', price: 2 },
];

describe('BaseDataService', () => {
  beforeEach(() => {
    // Los errores esperados se escriben en consola; no ensuciar la salida de los tests.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  it('carga los datos y avisa con onLoad', async () => {
    const service = await loaded(new ItemService(fakeIpc(ITEMS), fakeNotifications()));
    expect(service.getAll()).toHaveLength(3);
    expect(service.loadFailed).toBe(false);
  });

  describe('si la lista no se puede leer', () => {
    it('avisa, marca la carga como fallida y aun así emite onLoad (las pantallas no se quedan cargando)', async () => {
      const notifications = fakeNotifications();
      const service = await loaded(new ItemService(fakeIpc(new Error('JSON roto')), notifications));
      expect(service.loadFailed).toBe(true);
      expect(service.getAll()).toEqual([]);
      expect(notifications.error).toHaveBeenCalledWith(expect.objectContaining({ header: 'No he podido leer tus cosas', persistent: true }));
    });

    it('no sobrescribe nunca el fichero aunque se cree algo nuevo', async () => {
      const ipc = fakeIpc(new Error('JSON roto'));
      const service = await loaded(new ItemService(ipc, fakeNotifications()));
      service.createOne({ id: '', name: 'Nuevo' });
      await Promise.resolve();
      expect(ipc.invoke).not.toHaveBeenCalledWith('saveItems', expect.anything());
    });
  });

  it('si falla el guardado, avisa con un error que no desaparece solo', async () => {
    const ipc = fakeIpc(ITEMS);
    const notifications = fakeNotifications();
    const service = await loaded(new ItemService(ipc, notifications));
    ipc.failSave = true;
    const ok = await service.save();
    expect(ok).toBe(false);
    expect(notifications.error).toHaveBeenCalledWith(expect.objectContaining({ persistent: true }));
  });

  describe('find', () => {
    it('busca textos por «contiene» sin distinguir mayúsculas', async () => {
      const service = await loaded(new ItemService(fakeIpc(ITEMS), fakeNotifications()));
      expect(service.find({ name: 'mica' }).map((i) => i.id)).toEqual(['b']);
    });

    it('combina varias condiciones', async () => {
      const service = await loaded(new ItemService(fakeIpc(ITEMS), fakeNotifications()));
      expect(service.find({ name: 'a', price: 2 }).map((i) => i.id)).toEqual(['b', 'c']);
    });

    it('sin condiciones devuelve todo (antes no devolvía nada)', async () => {
      const service = await loaded(new ItemService(fakeIpc(ITEMS), fakeNotifications()));
      expect(service.find({})).toHaveLength(3);
    });

    it('no ejecuta código que venga en la búsqueda', async () => {
      const service = await loaded(new ItemService(fakeIpc(ITEMS), fakeNotifications()));
      expect(service.find({ name: "'); throw new Error('x'); ('" })).toEqual([]);
    });
  });

  describe('deleteById', () => {
    it('borra solo el elemento indicado', async () => {
      const ipc = fakeIpc(ITEMS.map((i) => ({ ...i })));
      const service = await loaded(new ItemService(ipc, fakeNotifications()));
      service.deleteById('b');
      expect(service.getAll().map((i) => i.id)).toEqual(['a', 'c']);
    });

    it('con un id que no existe no borra nada (antes borraba el último)', async () => {
      const ipc = fakeIpc(ITEMS.map((i) => ({ ...i })));
      const service = await loaded(new ItemService(ipc, fakeNotifications()));
      expect(service.deleteById('no-existe')).toBeUndefined();
      expect(service.getAll().map((i) => i.id)).toEqual(['a', 'b', 'c']);
      expect(ipc.invoke).not.toHaveBeenCalledWith('saveItems', expect.anything());
    });
  });

  it('updateById con un id que no existe no pierde el cambio', async () => {
    const service = await loaded(new ItemService(fakeIpc([]), fakeNotifications()));
    service.updateById('x', { id: 'x', name: 'Recuperado' });
    expect(service.findById('x')?.name).toBe('Recuperado');
  });

  describe('numeración', () => {
    it('da a cada registro nuevo el siguiente número y su nombre', async () => {
      const service = await loaded(new ItemService(fakeIpc([{ id: 'v1', name: 'V-00000007', number: 7 }]), fakeNotifications(), { numberPrefix: 'V' }));
      const created = service.createOne({ id: '', name: '' });
      expect(created.number).toBe(8);
      expect(created.name).toBe('V-00000008');
      expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('en una creación múltiple cada uno recibe un número distinto', async () => {
      const service = await loaded(new ItemService(fakeIpc([]), fakeNotifications(), { numberPrefix: 'C' }));
      const created = service.create([{ id: '', name: '' }, { id: '', name: '' }]);
      expect(created.map((i) => i.name)).toEqual(['C-00000001', 'C-00000002']);
    });

    it('con registros antiguos sin número, lo saca del nombre para no repetirlo', async () => {
      const service = await loaded(new ItemService(fakeIpc([{ id: 'old', name: 'E-00000001' }]), fakeNotifications(), { numberPrefix: 'E' }));
      expect(service.createOne({ id: '', name: '' }).name).toBe('E-00000002');
    });
  });
});
