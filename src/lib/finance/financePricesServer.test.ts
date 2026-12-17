import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildFinancePricesResponse } from './financePricesServer';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const quote = (value = 4997.5, currency = 'ARS') => ({
  chart: { result: [{ meta: { regularMarketPrice: value, currency, previousClose: 4800 } }] },
});

describe('BYMA / CEDEAR quotation safety', () => {
  it('quotes MSTR.BA in Argentine pesos, not the US MSTR share', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const target=String(url); urls.push(target);
      if (target.includes('/chart/MSTR.BA?')) return new Response(JSON.stringify(quote()), {status:200});
      if (target.includes('es.finance.yahoo.com/quote/')) return new Response('', {status:403});
      if (target.includes('google.com/finance/')) return new Response('', {status:404});
      throw new Error('unexpected URL '+target);
    }));
    const result=await buildFinancePricesResponse('MSTR');
    expect(result.prices.MSTR).toMatchObject({
      ticker:'MSTR',price:4997.5,currency:'ARS',exchange:'BCBA',source:'yahoo-finance',
    });
    expect(result.prices.MSTR.url).toContain('/quote/MSTR.BA/');
    expect(urls.some(url=>url.includes('/chart/MSTR?'))).toBe(false);
  });

  it.each(['AAPL','NVDA','TSLA','SPY','MSTR','MU','IREN','IBIT','COIN'])(
    '%s uses local CEDEAR price and preserves ticker key', async ticker => {
      const urls:string[]=[];
      vi.stubGlobal('fetch', vi.fn(async (url:string)=>{
        const target=String(url); urls.push(target);
        if(target.includes('/chart/')) return new Response(JSON.stringify(quote(4700)),{status:200});
        return new Response('',{status:403});
      }));
      const result=await buildFinancePricesResponse(ticker);
      expect(result.prices[ticker]).toMatchObject({ticker,price:4700,currency:'ARS',exchange:'BCBA'});
      expect(urls.some(url=>url.includes('/chart/'+ticker+'.BA?'))).toBe(true);
      expect(urls.some(url=>url.includes('/chart/'+ticker+'?'))).toBe(false);
    },
  );

  it('tries Google BCBA if both local Yahoo chart endpoints fail', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url:string)=>{
      const target=String(url);
      if(target.includes('/chart/')) return new Response('',{status:429});
      if(target.includes('google.com/finance/')) return new Response('<div data-last-price="4.700"></div>',{status:200});
      return new Response('',{status:404});
    }));
    const result=await buildFinancePricesResponse('MSTR');
    expect(result.prices.MSTR).toMatchObject({price:4700,currency:'ARS',exchange:'BCBA'});
  });

  it('rejects USD prices silently returned under a local ticker', async () => {
    const urls:string[]=[];
    vi.stubGlobal('fetch', vi.fn(async (url:string)=>{
      const target=String(url);urls.push(target);
      if(target.includes('/chart/')) return new Response(JSON.stringify(quote(57.125,'USD')),{status:200});
      if(target.includes('google.com/finance/')) return new Response('',{status:404});
      return new Response('',{status:403});
    }));
    const result=await buildFinancePricesResponse('MSTR');
    expect(result.ok).toBe(false);
    expect(result.prices.MSTR).toMatchObject({price:0,currency:'ARS',source:'missing'});
    expect(urls.some(url=>url.includes('/chart/MSTR?'))).toBe(false);
  });
});
