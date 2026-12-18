import { describe, expect, it } from 'vitest';
import { matchesSearch, normalizeForSearch } from 'src/libs/domain';

describe('buscar en las listas (U14)', () => {
  it('no distingue tildes ni mayúsculas', () => {
    expect(normalizeForSearch('  Pigmento AZUL Océano ')).toBe('pigmento azul oceano');
    expect(matchesSearch(['Pigmento azul océano'], 'OCEANO')).toBe(true);
  });

  it('cada palabra tiene que aparecer, en cualquier orden y en cualquiera de los textos', () => {
    expect(matchesSearch(['Pigmento azul océano', 'Caja de pigmentos'], 'azul caja')).toBe(true);
    expect(matchesSearch(['Pigmento azul océano'], 'azul dorado')).toBe(false);
  });

  it('sin nada que buscar, encaja todo', () => {
    expect(matchesSearch(['Lo que sea'], '')).toBe(true);
    expect(matchesSearch([], '   ')).toBe(true);
    expect(matchesSearch([null, undefined, 3], '3')).toBe(true);
  });
});
