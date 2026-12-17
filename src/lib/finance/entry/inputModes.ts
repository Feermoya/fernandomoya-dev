/**
 * Modos de carga de una inversión: por monto o por nominales (unidades).
 */

export type EntryInputMode = 'amount' | 'units';

export type EntryAmountCurrency = 'ARS' | 'USD';

export const ENTRY_INPUT_MODE_LABELS: Record<EntryInputMode, string> = {
  amount: 'Monto',
  units: 'Nominales',
};

export const QUICK_AMOUNT_OPTIONS_USD = [50, 100, 200, 500] as const;

/** Chips rápidos de nominales (acciones / CEDEARs). */
export const QUICK_UNIT_OPTIONS = [1, 5, 10, 50, 100] as const;

export function parsePositiveNumber(raw: string): number | null {
  const n = Number(String(raw).replace(',', '.').trim());
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

/**
 * Precio por nominal con separadores argentinos de miles opcionales.
 * ARS "4.760" equivale a 4760; USD "153.75" conserva sus decimales.
 * Nunca convertir monedas ni inferir una cotización.
 */
export function parseManualUnitPrice(raw: string, currency: EntryAmountCurrency): number | null {
  const clean = String(raw).trim().replace(/\s/g, '');
  if (!/^[0-9.,]+$/.test(clean)) return null;
  let normalized = clean;
  const dot = clean.lastIndexOf('.');
  const comma = clean.lastIndexOf(',');
  if (dot >= 0 && comma >= 0) {
    // El último separador es el decimal y el otro agrupa miles.
    const decimal = dot > comma ? '.' : ',';
    normalized = decimal === '.'
      ? clean.replace(/,/g, '')
      : clean.replace(/\./g, '').replace(',', '.');
  } else if (comma >= 0) {
    normalized = currency === 'USD' && /^\d{1,3}(,\d{3})+$/.test(clean)
      ? clean.replace(/,/g, '')
      : clean.replace(',', '.');
  } else if (dot >= 0 && currency === 'ARS' && /^\d{1,3}(\.\d{3})+$/.test(clean)) {
    normalized = clean.replace(/\./g, '');
  }
  return parsePositiveNumber(normalized);
}

/** Monto a partir de nominales × precio. */
export function amountFromUnits(
  units: number,
  unitPrice: number,
  currency: EntryAmountCurrency = 'ARS',
): number {
  if (!(units > 0) || !(unitPrice > 0)) return 0;
  const raw = units * unitPrice;
  if (currency === 'USD') return Math.round(raw * 100) / 100;
  return Math.round(raw);
}

/** Nominales estimados a partir de monto ÷ precio (3 decimales). */
export function unitsFromAmount(amount: number, unitPrice: number): number {
  if (!(amount > 0) || !(unitPrice > 0)) return 0;
  return Math.round((amount / unitPrice) * 1000) / 1000;
}

export function formatUnits(units: number): string {
  if (!Number.isFinite(units)) return '—';
  return units.toLocaleString('es-AR', {
    maximumFractionDigits: units % 1 === 0 ? 0 : 8,
  });
}

export function normalizeAmountCurrency(raw: unknown): EntryAmountCurrency {
  return String(raw ?? 'ARS').toUpperCase() === 'USD' ? 'USD' : 'ARS';
}
