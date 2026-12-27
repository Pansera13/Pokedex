// Mesmo formato aceito por wishlist_tcgdex_id_check.
export const isTcgdexId = (id: unknown): id is string => typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/.test(id)
