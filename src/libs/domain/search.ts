/** Texto sin tildes ni mayúsculas, para buscar («Océano» → «oceano»). */
export function normalizeForSearch(text: string | null | undefined): string {
  return (text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/**
 * ¿Encaja lo que se busca con estos textos? Cada palabra buscada tiene que aparecer en alguno,
 * sin importar tildes, mayúsculas ni el orden («azul pigmento» encuentra «Pigmento azul océano»).
 */
export function matchesSearch(texts: readonly (string | number | null | undefined)[], term: string | null | undefined): boolean {
  const words = normalizeForSearch(term).split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return true;
  }
  const haystack = normalizeForSearch(texts.filter((text) => text !== null && text !== undefined).join(' '));
  return words.every((word) => haystack.includes(word));
}
