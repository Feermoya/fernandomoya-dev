/** Tickers de cripto consultados en Yahoo Finance (USD). */

export const CRYPTO_TICKERS = new Set([
  'BTC',
  'ETH',
  'SOL',
  'ADA',
  'XRP',
  'DOGE',
  'DOT',
  'AVAX',
  'MATIC',
  'LINK',
  'UNI',
  'LTC',
  'BNB',
  'SHIB',
  'TRX',
  'XLM',
  'ATOM',
  'NEAR',
  'APT',
  'ARB',
  'OP',
  'BCH',
  'ETC',
  'FIL',
  'ICP',
  'HBAR',
  'VET',
  'ALGO',
  'AAVE',
  'MKR',
  'CRO',
  'USDT',
  'USDC',
]);

export function isCryptoTicker(ticker: string): boolean {
  const t = ticker.trim().toUpperCase();
  if (!t) return false;
  if (t.endsWith('-USD')) return true;
  return CRYPTO_TICKERS.has(t);
}

export function toYahooCryptoSymbol(ticker: string): string {
  const t = ticker.trim().toUpperCase();
  if (t.includes('-')) return t;
  return `${t}-USD`;
}

/** Acciones y CEDEARs no llevan -USD. Para cripto, mantener par USD. */
export function toYahooMarketSymbol(ticker: string): string {
  const sym = ticker.trim().toUpperCase();
  if (!sym) return '';
  if (isCryptoTicker(sym)) return toYahooCryptoSymbol(sym);
  // Los CEDEARs cotizan en Yahoo con sufijo .BA, que no debe alterarse.
  if (sym.endsWith('.BA')) return sym;
  // Para acciones estadounidenses clase B, Yahoo usa BRK-B.
  return sym.replace(/\./g, '-');
}

export function buildYahooFinanceQuoteUrl(ticker: string): string {
  const sym = toYahooMarketSymbol(ticker);
  return `https://es.finance.yahoo.com/quote/${encodeURIComponent(sym)}/`;
}

/** Logos de referencia para cripto cuando Yahoo no devuelve imagen. No se persisten. */
export const CRYPTO_LOGO_FALLBACKS: Record<string, string> = {
  BTC: 'https://1000logos.net/wp-content/uploads/2018/05/Bitcoin-Logo.png',
};

export function getCryptoLogoFallbackUrl(ticker: string): string | undefined {
  const base = ticker.trim().toUpperCase().replace(/-USD$/, '');
  return CRYPTO_LOGO_FALLBACKS[base];
}

// La cotización argentina representa UN CEDEAR, no una acción de EE. UU.
export function toYahooBuenosAiresSymbol(ticker: string): string {
  const normalized = ticker.trim().toUpperCase();
  return normalized.endsWith('.BA') ? normalized : `${normalized}.BA`;
}
