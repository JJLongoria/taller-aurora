import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BaseDataService, DataServiceOptions } from 'src/app/services/base-data.service';
import { dataStore, FakeIpc, fakeIpc, fakeNotifications, loaded } from './fake-ipc';

interface Item {
  id: string;
  name: string;
  number?: number;
  price?: number;
}

class ItemService extends BaseDataService<Item> {
  constructor(ipc: FakeIpc, notifications = fakeNotifications(), options: Partial<DataServiceOptions> = {}) {
    super(dataStore(ipc, notifications), notifications as any, { collection: 'items', label: 'cosas', ...options });
  }
}

const ITEMS: Item[] = [
  { id: 'a', name: 'Resina epoxi', price: 10 },
  { id: 'b', name: 'Mica dorada', price: 2 },
  { id: 'c', name: 'Pigmento azul', price: 2 },
];

const make = (items: Item[] = ITEMS, options: Partial<DataServiceOptions> = {}) => {
  const ipc = fakeIpc({ items });
  const notifications = fakeNotifications();
  return { ipc, notifications, service: new ItemService(ipc, notifications, options) };
};

describe('BaseDataService', () => {
  beforeEach(() => {
    // Los errores esperados se escriben en consola; no ensuciar la salida de los tests.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  it('carga los datos y avisa con onLoad', async () => {
    const { service } = make();
    await loaded(service);
    expect(service.getAll()).toHaveLength(3);
    expect(service.loadFailed).toBe(false);
  });

  describe('guardar', () => {
    it('guarda solo el registro que cambia, no la lista entera', async () => {
      const { ipc, service } = make();
      await loaded(service);
      service.updateById('b', { id: 'b', name: 'Mica plateada', price: 3 });
      await vi.waitFor(() => expect(ipc.changeSets).toHaveLength(1));
      expect(ipc.changeSets[0].collections).toEqual({ items: { upsert: [{ id: 'b', name: 'Mica plateada', price: 3 }], delete: [] } });
      expect(ipc.db['items'].map((i) => i.name)).toEqual(['Resina epoxi', 'Mica plateada', 'Pigmento azul']);
    });

    it('borrar manda solo el id, y cambia la misma lista que tienen abierta las pantallas', async () => {
      const { ipc, service } = make();
      await loaded(service);
      const openInPage = service.getAll();
      service.delete([ITEMS[0], ITEMS[2]]);
      expect(openInPage.map((i) => i.id)).toEqual(['b']);
      await vi.waitFor(() => expect(ipc.changeSets).toHaveLength(1));
      expect(ipc.changeSets[0].collections.items).toEqual({ upsert: [], delete: ['a', 'c'] });
    });

    it('guarda lo que tenga el objeto en el momento de pedirlo, aunque cambie después', async () => {
      const { ipc, service } = make();
      await loaded(service);
      const item = service.findById('a');
      item.price = 11;
      const saved = service.saveItems([item]);
      item.price = 99;
      expect(await saved).toBe(true);
      expect(ipc.db['items'][0].price).toBe(11);
    });

    it('si falla el guardado, avisa con un error que no desaparece solo y vuelve a dejar lo guardado', async () => {
      const { ipc, notifications, service } = make();
      await loaded(service);
      const openInPage = service.findById('a');
      ipc.failSaves = true;
      openInPage.price = 50;
      expect(await service.saveItems([openInPage])).toBe(false);
      expect(notifications.error).toHaveBeenCalledWith(expect.objectContaining({ header: 'No se han podido guardar los últimos cambios', persistent: true }));
      // El mismo objeto vuelve a tener el valor guardado.
      expect(openInPage.price).toBe(10);
    });

    it('addOne, saveOne y removeById dicen si se ha guardado, para avisar solo cuando es verdad', async () => {
      const { ipc, service } = make();
      await loaded(service);
      const added = { id: '', name: 'Cadena dorada' };
      expect(await service.addOne(added)).toBe(true);
      expect(ipc.db['items'].map((i) => i.name)).toContain('Cadena dorada');
      expect(await service.saveOne({ ...added, price: 4 })).toBe(true);
      expect(ipc.db['items'].find((i) => i.id === added.id)?.price).toBe(4);
      expect(await service.removeById(added.id)).toBe(true);
      expect(await service.removeById('no-existe')).toBe(false);
      ipc.failSaves = true;
      expect(await service.removeById('a')).toBe(false);
      expect(service.findById('a')).toBeDefined(); // se ha vuelto a cargar lo guardado
    });

    it('un registro creado que no se pudo guardar desaparece de la lista', async () => {
      const { ipc, service } = make();
      await loaded(service);
      ipc.failSaves = true;
      service.createOne({ id: '', name: 'Nuevo' });
      expect(service.getAll()).toHaveLength(4);
      await vi.waitFor(() => expect(service.getAll()).toHaveLength(3));
    });
  });

  describe('si la lista no se puede leer', () => {
    it('avisa, marca la carga como fallida y aun así emite onLoad (las pantallas no se quedan cargando)', async () => {
      const ipc = fakeIpc({}, { unreadable: ['items'] });
      const notifications = fakeNotifications();
      const service = await loaded(new ItemService(ipc, notifications));
      expect(service.loadFailed).toBe(true);
      expect(service.getAll()).toEqual([]);
      expect(notifications.error).toHaveBeenCalledWith(expect.objectContaining({ header: 'No he podido leer tus cosas', persistent: true }));
    });

    it('no guarda nunca aunque se cree algo nuevo, avisa y lo quita de la lista', async () => {
      const ipc = fakeIpc({}, { unreadable: ['items'] });
      const notifications = fakeNotifications();
      const service = await loaded(new ItemService(ipc, notifications));
      expect(await service.saveItems([service.createOne({ id: '', name: 'Nuevo' })])).toBe(false);
      expect(ipc.invoke).not.toHaveBeenCalledWith('saveChanges', expect.anything());
      expect(notifications.error).toHaveBeenCalledWith(expect.objectContaining({ header: 'No se ha guardado ningún cambio en cosas' }));
      expect(service.getAll()).toEqual([]);
    });
  });

  describe('find', () => {
    it('busca textos por «contiene» sin distinguir mayúsculas', async () => {
      const { service } = make();
      await loaded(service);
      expect(service.find({ name: 'mica' }).map((i) => i.id)).toEqual(['b']);
    });

    it('combina varias condiciones', async () => {
      const { service } = make();
      await loaded(service);
      expect(service.find({ name: 'a', price: 2 }).map((i) => i.id)).toEqual(['b', 'c']);
    });

    it('sin condiciones devuelve todo (antes no devolvía nada)', async () => {
      const { service } = make();
      await loaded(service);
      expect(service.find({})).toHaveLength(3);
    });

    it('«false» encuentra también las casillas sin guardar (datos de la versión antigua)', async () => {
      const { service } = make([
        { id: 'a', name: 'Molde', broken: false },
        { id: 'b', name: 'Lámpara' },
        { id: 'c', name: 'Pistola', broken: true },
      ] as Item[]);
      await loaded(service);
      expect(service.find({ broken: false } as any).map((i) => i.id)).toEqual(['a', 'b']);
    });

    it('no ejecuta código que venga en la búsqueda', async () => {
      const { service } = make();
      await loaded(service);
      expect(service.find({ name: "'); throw new Error('x'); ('" })).toEqual([]);
    });
  });

  describe('deleteById', () => {
    it('borra solo el elemento indicado', async () => {
      const { service } = make();
      await loaded(service);
      service.deleteById('b');
      expect(service.getAll().map((i) => i.id)).toEqual(['a', 'c']);
    });

    it('con un id que no existe no borra nada (antes borraba el último)', async () => {
      const { ipc, service } = make();
      await loaded(service);
      expect(service.deleteById('no-existe')).toBeUndefined();
      expect(service.getAll().map((i) => i.id)).toEqual(['a', 'b', 'c']);
      expect(ipc.invoke).not.toHaveBeenCalledWith('saveChanges', expect.anything());
    });
  });

  it('updateById con un id que no existe no pierde el cambio', async () => {
    const { service } = make([]);
    await loaded(service);
    service.updateById('x', { id: 'x', name: 'Recuperado' });
    expect(service.findById('x')?.name).toBe('Recuperado');
  });

  describe('numeración', () => {
    it('da a cada registro nuevo el siguiente número y su nombre', async () => {
      const { service } = make([{ id: 'v1', name: 'V-00000007', number: 7 }], { numberPrefix: 'V' });
      await loaded(service);
      const created = service.createOne({ id: '', name: '' });
      expect(created.number).toBe(8);
      expect(created.name).toBe('V-00000008');
      expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('en una creación múltiple cada uno recibe un número distinto', async () => {
      const { service } = make([], { numberPrefix: 'C' });
      await loaded(service);
      const created = service.create([{ id: '', name: '' }, { id: '', name: '' }]);
      expect(created.map((i) => i.name)).toEqual(['C-00000001', 'C-00000002']);
    });

    it('con registros antiguos sin número, lo saca del nombre para no repetirlo', async () => {
      const { service } = make([{ id: 'old', name: 'E-00000001' }], { numberPrefix: 'E' });
      await loaded(service);
      expect(service.createOne({ id: '', name: '' }).name).toBe('E-00000002');
    });
  });
});
