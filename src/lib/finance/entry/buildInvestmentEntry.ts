/**
 * Construye una `FinanceEntry` de inversión a partir del formulario,
 * adjuntando snapshot de mercado cuando hay ticker.
 */

import { getEntryTicker } from '@/lib/finance/entryTicker';
import {
  amountFromUnits,
  normalizeAmountCurrency,
  parsePositiveNumber,
  parseManualUnitPrice,
  unitsFromAmount,
  type EntryAmountCurrency,
  type EntryInputMode,
} from '@/lib/finance/entry/inputModes';
import { fetchFinancePrices, type FinancePrice } from '@/lib/finance/financePrices';
import type { FinanceAsset, FinanceEntry } from '@/lib/finance/types';

export type BuildInvestmentEntryInput = {
  mode: EntryInputMode;
  /** Monto (modo amount) o vacío. */
  amountRaw: string;
  /** Nominales (modo units) o vacío. */
  unitsRaw: string;
  /** Cantidad efectiva recibida en Binance; opcional en modo monto. */
  cryptoUnitsRaw?: string;
  /** Moneda del monto en modo amount. En modo units se toma del precio. */
  amountCurrency?: EntryAmountCurrency;
  month: string;
  asset: FinanceAsset | '';
  platform: string;
  category: string;
  note: string;
  /** Precio ya consultado en UI (evita doble fetch si está fresco). */
  cachedPrice?: FinancePrice | null;
  /** Precio real por nominal ingresado desde el comprobante, sin consultar cotizaciones. */
  manualUnitPriceRaw?: string;
  manualPriceCurrency?: EntryAmountCurrency;
};

export type BuildInvestmentEntryResult =
  | { ok: true; entry: FinanceEntry; price?: FinancePrice }
  | { ok: false; error: string };

function newEntryId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function attachMarketFields(entry: FinanceEntry, ticker: string, row: FinancePrice): void {
  const currency = row.currency ?? 'ARS';
  entry.buyPrice = row.price;
  entry.buyCurrency = currency;
  entry.buySnapshot = {
    ticker,
    price: row.price,
    currency,
    source: row.source,
    fetchedAt: row.fetchedAt,
    exchange: row.exchange,
    url: row.url,
  };
}

function roundAmount(amount: number, currency: EntryAmountCurrency): number {
  if (currency === 'USD') return Math.round(amount * 100) / 100;
  return Math.round(amount);
}

export async function buildInvestmentEntry(
  input: BuildInvestmentEntryInput,
): Promise<BuildInvestmentEntryResult> {
  const draft: FinanceEntry = {
    id: newEntryId(),
    month: input.month,
    type: 'investment',
    amount: 0,
    createdAt: new Date().toISOString(),
  };
  if (input.asset) draft.asset = input.asset;
  if (input.platform.trim()) draft.platform = input.platform.trim();
  if (input.category.trim()) draft.category = input.category.trim();
  if (input.note.trim()) draft.note = input.note.trim();

  const ticker = getEntryTicker(draft);
  const isCrypto = draft.asset === 'CRYPTO' || draft.asset === 'BTC';
  if (draft.asset === 'CRYPTO' && !ticker) {
    return { ok: false, error: 'Seleccioná una criptomoneda antes de guardar.' };
  }
  if (ticker) draft.ticker = ticker;

  const quoteTicker = ticker && isCrypto ? `${ticker}-USD` : ticker;
  const manualRaw = input.mode === 'units' ? input.manualUnitPriceRaw?.trim() : undefined;
  const hasManualPrice = Boolean(manualRaw);
  const manualPrice = hasManualPrice
    ? parseManualUnitPrice(manualRaw!, normalizeAmountCurrency(input.manualPriceCurrency))
    : null;
  if (hasManualPrice && manualPrice == null) {
    return { ok: false, error: 'Ingresá un precio por nominal válido.' };
  }

  let priceRow: FinancePrice | undefined = hasManualPrice && ticker
    ? {
        ticker: quoteTicker!,
        price: manualPrice!,
        currency: normalizeAmountCurrency(input.manualPriceCurrency),
        exchange: 'Manual',
        source: 'manual',
        fetchedAt: new Date().toISOString(),
        url: '',
      }
    : input.cachedPrice && input.cachedPrice.price > 0 &&
      input.cachedPrice.ticker.replace(/-USD$/, '') === ticker
      ? input.cachedPrice : undefined;

  // Una cotización estadounidense guardada en caché no representa al CEDEAR.
  if (!isCrypto && !hasManualPrice && input.mode === 'units' &&
      priceRow && (priceRow.currency !== 'ARS' || priceRow.exchange !== 'BCBA')) {
    priceRow = undefined;
  }
  if (ticker && !priceRow) {
    const result = await fetchFinancePrices([quoteTicker!]);
    const row = result.prices[quoteTicker!];
    if (row && row.price > 0 &&
        (isCrypto || input.mode !== 'units' ||
          (row.currency === 'ARS' && row.exchange === 'BCBA'))) {
      priceRow = row;
    }
  }

  if (input.mode === 'units') {
    const units = parsePositiveNumber(input.unitsRaw);
    if (units == null) {
      return { ok: false, error: 'Indicá cuántos nominales compraste.' };
    }
    if (!ticker) {
      return {
        ok: false,
        error: 'Para cargar nominales, indicá el ticker del CEDEAR (ej. MSTR, NVDA).',
      };
    }
    if (!priceRow || !(priceRow.price > 0)) {
      return {
        ok: false,
        error: `No conseguimos la cotización argentina de ${ticker}. Ingresá el precio por nominal de tu comprobante.`,
      };
    }
    const currency = normalizeAmountCurrency(priceRow.currency);
    draft.amountCurrency = currency;
    draft.amount = amountFromUnits(units, priceRow.price, currency);
    if (draft.amount <= 0) {
      return { ok: false, error: 'El monto calculado es inválido.' };
    }
    attachMarketFields(draft, ticker, priceRow);
    draft.estimatedUnits = isCrypto ? Number(units.toFixed(8)) : Math.round(units * 1000) / 1000;
    if (isCrypto) draft.quantitySource = 'actual';
    if (!draft.asset && currency === 'USD') draft.asset = 'USD';
    return { ok: true, entry: draft, price: priceRow };
  }

  const amount = parsePositiveNumber(input.amountRaw);
  if (amount == null) {
    return { ok: false, error: 'Indicá un monto válido.' };
  }
  const amountCurrency = normalizeAmountCurrency(input.amountCurrency);
  draft.amountCurrency = amountCurrency;
  draft.amount = roundAmount(amount, amountCurrency);
  if (!draft.asset && amountCurrency === 'USD') draft.asset = 'USD';

  if (ticker && priceRow && priceRow.price > 0) {
    attachMarketFields(draft, ticker, priceRow);
    const priceCurrency = normalizeAmountCurrency(priceRow.currency);
    if (priceCurrency === amountCurrency) {
      draft.estimatedUnits = isCrypto
        ? Number((draft.amount / priceRow.price).toFixed(8))
        : unitsFromAmount(draft.amount, priceRow.price);
    }
  }
  if (isCrypto && input.cryptoUnitsRaw?.trim()) {
    const actualUnits = parsePositiveNumber(input.cryptoUnitsRaw);
    if (actualUnits == null || Number(actualUnits.toFixed(8)) <= 0) {
      return { ok: false, error: 'Revisá la cantidad de criptomoneda recibida.' };
    }
    draft.estimatedUnits = Number(actualUnits.toFixed(8));
    draft.quantitySource = 'actual';
  }

  return { ok: true, entry: draft, price: priceRow };
}

/** Consulta precio para preview en UI (modo nominales). */
export async function fetchTickerPriceForEntry(
  ticker: string,
  isCrypto = false,
): Promise<FinancePrice | null> {
  const normalized = ticker.trim().toUpperCase();
  if (!normalized) return null;
  const symbol = isCrypto ? `${normalized.replace(/-USD$/, '')}-USD` : normalized;
  const result = await fetchFinancePrices([symbol]);
  const row = result.prices[symbol];
  if (!row || !(row.price > 0)) return null;
  return row;
}
