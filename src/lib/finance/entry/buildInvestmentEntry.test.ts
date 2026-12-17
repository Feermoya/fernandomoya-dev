import { describe, expect, it } from 'vitest';
import { buildInvestmentEntry } from '@/lib/finance/entry/buildInvestmentEntry';
import {
  amountFromUnits,
  normalizeAmountCurrency,
} from '@/lib/finance/entry/inputModes';
import {
  entryAmountCurrency,
  getMonthlyInvested,
  getTotalInvested,
} from '@/lib/finance/calculations';
import type { FinanceEntry } from '@/lib/finance/types';
import type { FinancePrice } from '@/lib/finance/financePrices';

const price = (partial: Partial<FinancePrice> & Pick<FinancePrice, 'ticker' | 'price'>): FinancePrice => ({
  exchange: 'BCBA',
  currency: 'ARS',
  source: 'google-finance',
  fetchedAt: '2026-07-29T12:00:00.000Z',
  url: '',
  ...partial,
});

describe('amountCurrency helpers', () => {
  it('normalizes currency and treats legacy as ARS', () => {
    expect(normalizeAmountCurrency('usd')).toBe('USD');
    expect(normalizeAmountCurrency('ARS')).toBe('ARS');
    expect(normalizeAmountCurrency(undefined)).toBe('ARS');
    expect(entryAmountCurrency({})).toBe('ARS');
    expect(entryAmountCurrency({ amountCurrency: 'USD' })).toBe('USD');
  });

  it('rounds USD amounts to cents and ARS to whole pesos', () => {
    expect(amountFromUnits(1.5, 10.333, 'USD')).toBe(15.5);
    expect(amountFromUnits(1.5, 1000.4, 'ARS')).toBe(1501);
  });

  it('sums invested amounts per currency', () => {
    const entries: FinanceEntry[] = [
      {
        id: '1',
        month: '2026-07',
        type: 'investment',
        amount: 100_000,
        createdAt: 'a',
      },
      {
        id: '2',
        month: '2026-07',
        type: 'investment',
        amount: 50,
        amountCurrency: 'USD',
        createdAt: 'b',
      },
      {
        id: '3',
        month: '2026-06',
        type: 'investment',
        amount: 25,
        amountCurrency: 'USD',
        createdAt: 'c',
      },
    ];
    expect(getMonthlyInvested(entries, '2026-07', 'ARS')).toBe(100_000);
    expect(getMonthlyInvested(entries, '2026-07', 'USD')).toBe(50);
    expect(getTotalInvested(entries, 'USD')).toBe(75);
  });
});

describe('buildInvestmentEntry', () => {
  it('loads amount mode in ARS by default', async () => {
    const result = await buildInvestmentEntry({
      mode: 'amount',
      amountRaw: '150000',
      unitsRaw: '',
      month: '2026-07',
      asset: '',
      platform: 'Balanz',
      category: '',
      note: '',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entry.amount).toBe(150_000);
    expect(result.entry.amountCurrency).toBe('ARS');
  });

  it('loads amount mode in USD with cents', async () => {
    const result = await buildInvestmentEntry({
      mode: 'amount',
      amountRaw: '99.999',
      unitsRaw: '',
      amountCurrency: 'USD',
      month: '2026-07',
      asset: '',
      platform: 'Balanz',
      category: 'MEP',
      note: '',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entry.amount).toBe(100);
    expect(result.entry.amountCurrency).toBe('USD');
    expect(result.entry.asset).toBe('USD');
  });

  it('loads units mode using USD price currency', async () => {
    const result = await buildInvestmentEntry({
      mode: 'units',
      amountRaw: '',
      unitsRaw: '2',
      month: '2026-07',
      asset: 'CEDEAR',
      platform: 'Balanz',
      category: 'AAPL',
      note: '',
      manualUnitPriceRaw: '150.25',
      manualPriceCurrency: 'USD',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entry.amount).toBe(300.5);
    expect(result.entry.amountCurrency).toBe('USD');
    expect(result.entry.estimatedUnits).toBe(2);
    expect(result.entry.buyCurrency).toBe('USD');
  });

  it('loads units mode using ARS price currency', async () => {
    const result = await buildInvestmentEntry({
      mode: 'units',
      amountRaw: '',
      unitsRaw: '10',
      month: '2026-07',
      asset: 'CEDEAR',
      platform: 'Balanz',
      category: 'MELI',
      note: '',
      cachedPrice: price({
        ticker: 'MELI',
        price: 12_345.6,
        currency: 'ARS',
      }),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entry.amount).toBe(123_456);
    expect(result.entry.amountCurrency).toBe('ARS');
    expect(result.entry.estimatedUnits).toBe(10);
  });

  it('registers ETH on Binance in ARS with the actual received quantity', async () => {
    const result = await buildInvestmentEntry({
      mode: 'amount', amountRaw: '50000', unitsRaw: '', cryptoUnitsRaw: '0.01234567',
      amountCurrency: 'ARS', month: '2026-11', asset: 'CRYPTO',
      platform: 'Binance', category: 'ETH', note: '',
      cachedPrice: price({ ticker: 'ETH-USD', price: 2800, currency: 'USD', source: 'binance' }),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entry.ticker).toBe('ETH');
    expect(result.entry.asset).toBe('CRYPTO');
    expect(result.entry.amount).toBe(50_000);
    expect(result.entry.estimatedUnits).toBe(0.01234567);
    expect(result.entry.quantitySource).toBe('actual');
    expect(result.entry.buyCurrency).toBe('USD');
  });

  it('preserves BTC 8-decimal precision when estimating a USD purchase', async () => {
    const result = await buildInvestmentEntry({
      mode: 'amount', amountRaw: '50', unitsRaw: '', amountCurrency: 'USD',
      month: '2026-11', asset: 'CRYPTO', platform: 'Binance', category: 'BTC', note: '',
      cachedPrice: price({ ticker: 'BTC-USD', price: 100000, currency: 'USD', source: 'binance' }),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entry.estimatedUnits).toBe(0.0005);
    expect(result.entry.ticker).toBe('BTC');
  });
});

describe('manual purchase price for CEDEARs', () => {
  it('loads 22 MSTR CEDEARs in pesos from the actual broker price without requiring any quote API', async () => {
    const result = await buildInvestmentEntry({
      mode: 'units', amountRaw: '', unitsRaw: '22',
      manualUnitPriceRaw: '4760', manualPriceCurrency: 'ARS',
      amountCurrency: 'ARS', month: '2026-12', asset: 'CEDEAR',
      platform: 'Balanz', category: 'MSTR', note: '',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entry).toMatchObject({
      ticker: 'MSTR', asset:'CEDEAR',
      estimatedUnits:22, amount:104720, amountCurrency:'ARS',
      buyPrice:4760, buyCurrency:'ARS',
      buySnapshot:{source:'manual',currency:'ARS',ticker:'MSTR'},
    });
  });

  it('keeps the original currency for US shares bought at a manually entered USD price', async () => {
    const result=await buildInvestmentEntry({
      mode:'units',amountRaw:'',unitsRaw:'2',manualUnitPriceRaw:'153.75',
      manualPriceCurrency:'USD',month:'2026-12',asset:'ETF',
      platform:'Balanz',category:'MSTR',note:'',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entry.amount).toBe(307.5);
    expect(result.entry.amountCurrency).toBe('USD');
  });

  it('rejects invalid user prices without creating a new investment', async () => {
    const result=await buildInvestmentEntry({
      mode:'units',amountRaw:'',unitsRaw:'22',manualUnitPriceRaw:'abc',
      manualPriceCurrency:'ARS',month:'2026-12',asset:'CEDEAR',
      platform:'Balanz',category:'MSTR',note:'',
    });
    expect(result).toMatchObject({ok:false});
  });
});

describe('locale-aware manually entered purchase prices', () => {
  it('recognizes Argentine thousands without shrinking a CEDEAR unit price', async () => {
    const result = await buildInvestmentEntry({
      mode: 'units', unitsRaw:'22', amountRaw:'', manualUnitPriceRaw:'4.760',
      manualPriceCurrency:'ARS', month:'2026-12',asset:'CEDEAR',
      platform:'Balanz',category:'MSTR',note:'',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entry.amount).toBe(104720);
    expect(result.entry.buyPrice).toBe(4760);
  });
});

describe('MSTR 17/12/2026 receipt regression', () => {
  it('22 local certificates x ARS 4,997.50 = ARS 109,945', async () => {
    const result=await buildInvestmentEntry({
      mode:'units',amountRaw:'',unitsRaw:'22',month:'2026-12',
      asset:'CEDEAR',platform:'Balanz',category:'MSTR',note:'',
      cachedPrice:price({
        ticker:'MSTR',price:4997.5,currency:'ARS',exchange:'BCBA',source:'yahoo-finance',
      }),
    });
    expect(result.ok).toBe(true);
    if(!result.ok)return;
    expect(result.entry).toMatchObject({
      ticker:'MSTR',asset:'CEDEAR',amount:109945,amountCurrency:'ARS',
      buyPrice:4997.5,buyCurrency:'ARS',estimatedUnits:22,
      buySnapshot:{exchange:'BCBA',source:'yahoo-finance'},
    });
  });

  it('does not accept a stale US stock quote for local MSTR nominales', async () => {
    const original=globalThis.fetch;
    try {
      globalThis.fetch=async()=>new Response(JSON.stringify({
        ok:false,prices:{},fetchedAt:new Date().toISOString(),
      }),{status:200});
      const result=await buildInvestmentEntry({
        mode:'units',amountRaw:'',unitsRaw:'22',month:'2026-12',
        asset:'CEDEAR',platform:'Balanz',category:'MSTR',note:'',
        cachedPrice:price({ticker:'MSTR',price:57.125,currency:'USD',exchange:'NASDAQ',source:'yahoo-finance'}),
      });
      expect(result).toMatchObject({ok:false});
    } finally {globalThis.fetch=original;}
  });
});
