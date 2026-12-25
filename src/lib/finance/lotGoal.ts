import type { FinanceEntry } from './types';
import type { FinancePricesMap } from './financePrices';
import { getEntryTicker } from './entryTicker';

export type LotGoal = {
  firstTargetUsd: number;
  targetUsd: number;
  balanceDate: string;
  ibitQuantity: number;
  ibitReferenceArs: number;
  mepReference: number;
  coins: Array<{ ticker: string; quantity: number; referenceUsd?: number }>;
};

const validNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
export function normalizeLotGoal(raw: unknown): LotGoal | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const v = raw as Partial<LotGoal>;
  if (!validNum(v.firstTargetUsd) || !validNum(v.targetUsd) || v.firstTargetUsd <= 0 ||
      v.targetUsd < v.firstTargetUsd || !validNum(v.ibitQuantity) ||
      !validNum(v.ibitReferenceArs) || !validNum(v.mepReference) ||
      !v.balanceDate || !/^\d{4}-\d{2}-\d{2}$/.test(v.balanceDate) || !Array.isArray(v.coins)) return undefined;
  const seen = new Set<string>();
  const coins: LotGoal['coins'] = [];
  for (const c of v.coins) {
    if (!c || typeof c.ticker !== 'string' || !/^[A-Z0-9]{2,20}$/.test(c.ticker) ||
        !validNum(c.quantity) || seen.has(c.ticker) || coins.length >= 25 ||
        (c.referenceUsd !== undefined && !validNum(c.referenceUsd))) return undefined;
    seen.add(c.ticker);
    coins.push({ ticker: c.ticker, quantity: c.quantity, referenceUsd: c.referenceUsd });
  }
  return { firstTargetUsd: v.firstTargetUsd, targetUsd: v.targetUsd, balanceDate: v.balanceDate,
    ibitQuantity: v.ibitQuantity, ibitReferenceArs: v.ibitReferenceArs, mepReference: v.mepReference, coins };
}

/** Los saldos iniciales son un corte confirmado: no sumar compras viejas otra vez. */
export function lotIbitQuantity(goal: LotGoal, entries: FinanceEntry[]) {
  let quantity = goal.ibitQuantity;
  let incomplete = false;
  for (const entry of entries) {
    if (getEntryTicker(entry) !== 'IBIT' || !['investment','investment_sale'].includes(entry.type)) continue;
    const operationDate = entry.importedSource?.tradeDate ||
      (Number.isFinite(Date.parse(entry.createdAt)) ? new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Argentina/Mendoza', year: 'numeric', month: '2-digit', day: '2-digit'
      }).format(new Date(entry.createdAt)) : '');
    if (!operationDate || operationDate <= goal.balanceDate) continue;
    const units = entry.importedSource?.quantity ?? entry.estimatedUnits;
    if (!validNum(units) || units <= 0) { incomplete = true; continue; }
    quantity += entry.type === 'investment_sale' ? -units : units;
  }
  if (quantity < 0) incomplete = true;
  return { quantity: Math.max(0, quantity), incomplete };
}

export function lotValuation(goal: LotGoal, entries: FinanceEntry[], prices: FinancePricesMap, mep: number | null) {
  const ibit = lotIbitQuantity(goal, entries);
  const quote = prices.IBIT;
  const liveIbit = quote?.source !== 'missing' && quote?.currency === 'ARS' && quote.price > 0;
  const liveMep = mep !== null && Number.isFinite(mep) && mep > 0;
  const rate = liveMep ? mep : goal.mepReference;
  const price = liveIbit ? quote.price : goal.ibitReferenceArs;
  let estimated = !liveIbit || !liveMep;
  let incomplete = ibit.incomplete || (ibit.quantity > 0 && (!rate || !price));
  const ibitUsd = rate > 0 ? ibit.quantity * price / rate : 0;
  let binanceUsd = 0;
  for (const coin of goal.coins) {
    if (!coin.quantity) continue;
    if (coin.ticker === 'USDT') { binanceUsd += coin.quantity; continue; }
    const row = prices[coin.ticker + '-USD'];
    const live = row?.source !== 'missing' && row?.currency === 'USD' && row.price > 0;
    const usd = live ? row.price : coin.referenceUsd ?? 0;
    if (!live) estimated = true;
    if (!usd) incomplete = true;
    binanceUsd += usd * coin.quantity;
  }
  return { ibitUsd, binanceUsd, totalUsd: ibitUsd + binanceUsd, quantity: ibit.quantity, estimated, incomplete };
}
