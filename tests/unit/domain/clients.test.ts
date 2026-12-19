import { describe, expect, it } from 'vitest';
import {
  clientOrdersSummary, clientSearchText, daysInMonth, daysUntilBirthday, formatBirthday, instagramUrl, instagramUser,
  isValidBirthday, matchesSearch, normalizeTaxId, provinceFromPostalCode, upcomingBirthdays,
} from 'src/libs/domain';
import { IClient } from 'src/libs/types/client.interface';
import { order } from './factories';

const client = (overrides: Partial<IClient> & { id: string }): IClient => ({ name: overrides.id, alias: '', ...overrides });

describe('cumpleaños', () => {
  it('febrero admite el 29, y los meses de 30 días no admiten el 31', () => {
    expect([1, 2, 4, 12].map(daysInMonth)).toEqual([31, 29, 30, 31]);
    expect(isValidBirthday({ day: 29, month: 2 })).toBe(true);
    expect(isValidBirthday({ day: 31, month: 4 })).toBe(false);
    expect(isValidBirthday({ day: 0, month: 1 })).toBe(false);
    expect(isValidBirthday({ day: 5 })).toBe(false);
    expect(isValidBirthday(undefined)).toBe(false);
  });

  it('se escribe con el nombre del mes', () => {
    expect(formatBirthday({ day: 24, month: 12 })).toBe('24 de diciembre');
    expect(formatBirthday({ day: 1, month: 1 })).toBe('1 de enero');
    expect(formatBirthday(undefined)).toBe('');
  });

  it('cuenta los días que faltan, también al pasar de año', () => {
    const today = new Date(2026, 11, 19);
    expect(daysUntilBirthday({ day: 19, month: 12 }, today)).toBe(0);
    expect(daysUntilBirthday({ day: 20, month: 12 }, today)).toBe(1);
    expect(daysUntilBirthday({ day: 2, month: 1 }, today)).toBe(14);
    // El de ayer ya pasó: falta casi un año (2027 no es bisiesto).
    expect(daysUntilBirthday({ day: 18, month: 12 }, today)).toBe(364);
    expect(daysUntilBirthday(undefined, today)).toBeUndefined();
  });

  it('el 29 de febrero se celebra el 28 si el año no es bisiesto', () => {
    expect(daysUntilBirthday({ day: 29, month: 2 }, new Date(2027, 1, 27))).toBe(1);
    expect(daysUntilBirthday({ day: 29, month: 2 }, new Date(2028, 1, 27))).toBe(2);
  });

  it('el inicio enseña los de los próximos 7 días, el más cercano primero', () => {
    const clients = [
      client({ id: 'Lucía', birthday: { day: 25, month: 12 } }),
      client({ id: 'Ana', birthday: { day: 26, month: 12 } }),
      client({ id: 'Carmen', birthday: { day: 19, month: 12 } }),
      client({ id: 'Sin cumpleaños' }),
      client({ id: 'Dentro de 8 días', birthday: { day: 27, month: 12 } }),
      client({ id: 'Beatriz', birthday: { day: 25, month: 12 } }),
    ];
    const upcoming = upcomingBirthdays(clients, new Date(2026, 11, 19));
    expect(upcoming.map(({ client, days }) => [client.name, days])).toEqual([['Carmen', 0], ['Beatriz', 6], ['Lucía', 6], ['Ana', 7]]);
  });
});

describe('datos de contacto', () => {
  it('de Instagram se queda solo con el usuario, se escriba como se escriba', () => {
    expect(instagramUser('@taller.aurora')).toBe('taller.aurora');
    expect(instagramUser('  taller_aurora ')).toBe('taller_aurora');
    expect(instagramUser('https://www.instagram.com/taller.aurora/?igsh=abc')).toBe('taller.aurora');
    expect(instagramUser('instagram.com/taller.aurora')).toBe('taller.aurora');
    expect(instagramUser('Taller de Aurora')).toBeUndefined();
    expect(instagramUser('')).toBeUndefined();
    expect(instagramUrl('taller.aurora')).toBe('https://www.instagram.com/taller.aurora/');
  });

  it('el NIF se guarda en mayúsculas y sin espacios, puntos ni guiones', () => {
    expect(normalizeTaxId(' b-41.000 000 ')).toBe('B41000000');
    expect(normalizeTaxId('  ')).toBeUndefined();
  });

  it('la provincia sale del código postal', () => {
    expect(provinceFromPostalCode('41001')).toBe('Sevilla');
    expect(provinceFromPostalCode('08001')).toBe('Barcelona');
    expect(provinceFromPostalCode('01001')).toBe('Álava');
    expect(provinceFromPostalCode('52001')).toBe('Melilla');
    expect(provinceFromPostalCode(' 28013 ')).toBe('Madrid');
    // No es un código postal de España.
    expect(provinceFromPostalCode('53001')).toBeUndefined();
    expect(provinceFromPostalCode('00001')).toBeUndefined();
    expect(provinceFromPostalCode('4100')).toBeUndefined();
    expect(provinceFromPostalCode(undefined)).toBeUndefined();
  });

  it('en la lista se encuentra por sus teléfonos (con o sin espacios), Instagram, población o NIF', () => {
    const lucia = client({
      id: 'Lucía Martín', alias: 'Tienda de regalos', phone: '955 12 34 56', otherPhone: '600 11 22 33',
      instagram: 'regalos.lucia', city: 'Dos Hermanas', province: 'Sevilla', taxId: 'B41000000',
    });
    for (const search of ['lucia', 'regalos', '955123456', '600 11', 'regalos.lucia', 'dos hermanas', 'sevilla', 'b41000000']) {
      expect(matchesSearch(clientSearchText(lucia), search), search).toBe(true);
    }
    expect(matchesSearch(clientSearchText(lucia), 'madrid')).toBe(false);
  });
});

describe('resumen de los encargos de una clienta', () => {
  it('cuenta los encargos, los pendientes, lo que te ha pagado y cuál fue el último', () => {
    const summary = clientOrdersSummary([
      order({ id: 'e3', number: 3, paid: true, paidment: 30.1, deliveryDate: new Date(2026, 11, 1) }),
      order({ id: 'e7', number: 7 }),
      order({ id: 'e5', number: 5, paid: true, paidment: 12.2 }),
      // Entregado, pero sin cobrar: ya no está pendiente.
      order({ id: 'e4', number: 4, deliveryDate: new Date(2026, 11, 5) }),
    ]);
    expect(summary).toMatchObject({ count: 4, pending: 1, paidTotal: 42.3 });
    expect(summary.last?.id).toBe('e7');
  });

  it('sin encargos, todo a cero', () => {
    expect(clientOrdersSummary([])).toEqual({ count: 0, pending: 0, paidTotal: 0, last: undefined });
  });
});
