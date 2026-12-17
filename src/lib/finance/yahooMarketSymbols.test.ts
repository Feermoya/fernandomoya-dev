import { describe, expect, it } from 'vitest';
import { buildYahooChartUrl } from './yahooFinanceParse';
import {
  buildYahooFinanceQuoteUrl, toYahooMarketSymbol,
  toYahooBuenosAiresSymbol, toYahooCryptoSymbol,
} from './tickerPricing';

describe('separate BYMA CEDEAR and US underlying quotation symbols', () => {
  it.each(['MSTR','AAPL','NVDA','TSLA','IBIT','SPY','MU','IREN','GOOGL','COIN'])(
    'creates .BA quote only when %s is requested on the Argentine market', ticker => {
      const local=toYahooBuenosAiresSymbol(ticker);
      expect(local).toBe(ticker+'.BA');
      expect(toYahooMarketSymbol(local)).toBe(local);
      expect(buildYahooChartUrl(local)).toContain('/chart/'+ticker+'.BA?');
      expect(buildYahooFinanceQuoteUrl(local)).toContain('/quote/'+ticker+'.BA/');
      expect(toYahooMarketSymbol(ticker)).toBe(ticker);
    },
  );
  it('avoids doubling the suffix and supports query2', () => {
    expect(toYahooBuenosAiresSymbol('mstr.ba')).toBe('MSTR.BA');
    expect(buildYahooChartUrl('MSTR.BA','query2')).toContain('query2.finance.yahoo.com/v8/finance/chart/MSTR.BA?');
  });
  it('keeps crypto USD sources separate',()=>{
    expect(toYahooCryptoSymbol('ETH')).toBe('ETH-USD');
    expect(toYahooMarketSymbol('BTC')).toBe('BTC-USD');
    expect(toYahooMarketSymbol('ETH-USD')).toBe('ETH-USD');
  });
});
