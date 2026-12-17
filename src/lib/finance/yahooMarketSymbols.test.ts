import { describe, expect, it } from 'vitest';
import { buildYahooChartUrl } from './yahooFinanceParse';
import { buildYahooFinanceQuoteUrl, toYahooMarketSymbol, toYahooCryptoSymbol } from './tickerPricing';

describe('stock and crypto Yahoo Finance symbol routes', () => {
  it.each(['MSTR','AAPL','NVDA','TSLA','IBIT','SPY','MU','IREN','GOOGL','COIN'])(
    'fetches %s as a real stock instead of the nonexistent *-USD crypto pair', ticker => {
      expect(toYahooMarketSymbol(ticker)).toBe(ticker);
      expect(buildYahooChartUrl(ticker)).toContain('/chart/'+ticker+'?');
      expect(buildYahooFinanceQuoteUrl(ticker)).toContain('/quote/'+ticker+'/');
      expect(buildYahooChartUrl(ticker)).not.toContain('-USD');
    },
  );
  it('preserves crypto USD markets and class-share symbols', () => {
    expect(toYahooMarketSymbol('BTC')).toBe('BTC-USD');
    expect(toYahooMarketSymbol('ETH-USD')).toBe('ETH-USD');
    expect(toYahooCryptoSymbol('SOL')).toBe('SOL-USD');
    expect(toYahooMarketSymbol('BRK.B')).toBe('BRK-B');
    expect(buildYahooChartUrl('MSTR', 'query2')).toContain('query2.finance.yahoo.com/v8/finance/chart/MSTR?');
  });
});
