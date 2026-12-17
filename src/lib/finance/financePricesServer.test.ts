import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildFinancePricesResponse } from './financePricesServer';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const sampleQuote = {
  chart: { result: [{ meta: {regularMarketPrice: 153.75, previousClose: 152.4, currency: 'USD'} }] },
};

describe('stock quote fallback from BCBA to real Yahoo symbols', () => {
  it('quotes MSTR and other US tickers after BCBA is missing', async () => {
    const called: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const target = String(url);
      called.push(target);
      if (target.includes('google.com/finance/')) return new Response('<html>No BCBA price</html>', {status: 200});
      if (target.includes('/v8/finance/chart/')) {
        if (target.includes('-USD')) throw new Error('Stock ticker was incorrectly marked as crypto');
        return new Response(JSON.stringify(sampleQuote), {status: 200});
      }
      return new Response('', {status: 403});
    }));
    const res = await buildFinancePricesResponse('MSTR,AAPL,NVDA,TSLA,IBIT');
    expect(res.ok).toBe(true);
    for (const ticker of ['MSTR','AAPL','NVDA','TSLA','IBIT']) {
      expect(res.prices[ticker]).toMatchObject({ticker,price:153.75,currency:'USD',source:'yahoo-finance'});
      expect(called.some(url=>url.includes('/chart/'+ticker+'?'))).toBe(true);
    }
  });

  it('uses query2 as a backup when Yahoo query1 rejects MSTR', async () => {
    const called: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const target=String(url); called.push(target);
      if (target.includes('google.com/finance/')) return new Response('No BCBA price', {status: 200});
      if (target.includes('query1.finance.yahoo.com')) return new Response('', {status: 429});
      if (target.includes('query2.finance.yahoo.com')) return new Response(JSON.stringify(sampleQuote), {status: 200});
      return new Response('', {status: 403});
    }));
    const res=await buildFinancePricesResponse('MSTR');
    expect(res.prices.MSTR).toMatchObject({price:153.75,currency:'USD',source:'yahoo-finance'});
    expect(called.some(url=>url.includes('query2.finance.yahoo.com/v8/finance/chart/MSTR'))).toBe(true);
  });
});
