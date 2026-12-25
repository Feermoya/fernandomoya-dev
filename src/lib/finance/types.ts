import type { FinanceBitcoinModule } from '@/lib/finance/bitcoin/types';
import type { FinanceMonitorStatus } from '@/lib/finance/monitor/status';
import type { FinancePortfolioHolding } from '@/lib/finance/portfolio/types';

export type { FinanceMonitorStatus };
export type { FinanceBitcoinModule };

export type FinanceEntryType =
  | 'income'
  | 'fixed_expense'
  | 'variable_expense'
  | 'investment_sale'
  | 'investment'
  | 'saving'
  | 'debt_payment'
  | 'free_spending';

export type FinanceAsset =
  | 'ARS'
  | 'USD'
  | 'BTC'
  | 'CRYPTO'
  | 'CEDEAR'
  | 'ETF'
  | 'EMERGENCY_FUND'
  | 'PROJECT'
  | 'OTHER';

export type FinanceEntryMarketSnapshot = {
  ticker: string;
  price: number;
  currency: string;
  source: 'google-finance' | 'yahoo-finance' | 'binance' | 'manual' | 'fallback' | 'missing';
  fetchedAt: string;
  exchange?: string;
  url?: string;
};

export type FinanceEntryMarketData = {
  ticker?: string;
  buyPrice?: number;
  buyCurrency?: string;
  estimatedUnits?: number;
  /** Cantidad real informada por usuario o estimada mediante cotización. */
  quantitySource?: 'actual' | 'estimated';
  buySnapshot?: FinanceEntryMarketSnapshot;
};

export type FinanceImportedSource = {
  provider: 'balanz'; externalId: string; importedAt: string; tradeDate: string;
  settlementDate?: string; quantity: number; unitPrice: number; currency: 'ARS' | 'USD';
  operation: 'BUY' | 'SELL'; grossAmount: number; netAmount?: number; fees?: number;
};

export type FinanceEntry = {
  importedSource?: FinanceImportedSource;
  id: string;
  month: string;
  type: FinanceEntryType;
  amount: number;
  /**
   * Moneda del monto invertido (`amount`).
   * Legacy sin campo = ARS. No confundir con `buyCurrency` (precio unitario).
   */
  amountCurrency?: 'ARS' | 'USD';
  asset?: FinanceAsset;
  platform?: string;
  category?: string;
  note?: string;
  createdAt: string;
  /** Ticker normalizado comprado en esta entrada, ej. SPY, GOOGL, BTC. */
  ticker?: string;
  /** Precio de mercado al momento de cargar la compra. No es precio en vivo. */
  buyPrice?: number;
  /** Moneda del precio de compra, ej. ARS o USD. */
  buyCurrency?: string;
  /** Cantidad estimada comprada: amount / buyPrice (solo si moneda compatible). */
  estimatedUnits?: number;
  /** Cantidad efectiva de cripto o estimación de cotización. */
  quantitySource?: 'actual' | 'estimated';
  /** Snapshot opcional del precio al cargar la compra. */
  buySnapshot?: FinanceEntryMarketSnapshot;
};

export type FinanceGoalCategory =
  | 'emergency'
  | 'investment'
  | 'car'
  | 'home'
  | 'business'
  | 'travel'
  | 'freedom'
  | 'other';

export type FinanceGoal = {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  category: FinanceGoalCategory;
  deadline?: string;
  createdAt: string;
};

export type MonthlyChallenge = {
  id: string;
  month: string;
  title: string;
  targetAmount: number;
  completed: boolean;
};

export type MonthlyInvestmentPlanItemStatus = 'pending' | 'completed';

export type MonthlyInvestmentPlanItem = {
  id: string;
  month: string;
  label: string;
  matchTerms: string[];
  createdAt: string;
  /** Precio de referencia manual (ARS), ej. CEDEAR en BCBA. Legacy/fallback; el flujo principal usa precios dinámicos. */
  referencePrice?: number;
  /** Cantidad objetivo mínima a cubrir (default 1). */
  targetUnits?: number;
};

export type FinanceReminderSettings = {
  enabled: boolean;
  /** Solo dígitos, con código país (ej. 5491123456789). */
  phoneDigits: string;
  /** Días del mes (1–28) — legacy; el job ya no depende de esto. */
  daysOfMonth: number[];
  /** API key de CallMeBot (se sincroniza a la nube; el cron la lee desde ahí). */
  callMeBotApiKey?: string;
  messageTemplate?: string;
  /** Claves de recordatorio WhatsApp ya enviadas: `YYYY-MM-wN`. */
  lastCronReminderKeys?: string[];
  /** WhatsApp automático cuando hay alertas de mercado relevantes. */
  marketWhatsAppEnabled?: boolean;
  /** Huellas estables ya avisadas: `loss-since-buy:TSLA`. */
  lastMarketAlertKeys?: string[];
  /**
   * ISO de último envío exitoso por huella (enfriamiento ante oscilación cerca del umbral).
   * Compatible con estados viejos sin este campo.
   */
  lastMarketAlertSentAt?: Record<string, string>;
};

export type FinancePreferences = {
  quickAmounts: number[];
  reminder: FinanceReminderSettings;
};

/** Meta opcional para nivel 10 (patrimonio / inversión total). */
export type FinanceState = {
  entries: FinanceEntry[];
  goals: FinanceGoal[];
  challenges: MonthlyChallenge[];
  currentMonth: string;
  wealthTarget?: number;
  preferences?: FinancePreferences;
  monthlyInvestmentPlan?: MonthlyInvestmentPlanItem[];
  /** Meta personal mensual en ARS; no afecta los umbrales de niveles. */
  monthlyInvestmentTargets?: Record<string, number>;
  /**
   * Posiciones históricas / cartera inicial.
   * No cuentan como inversiones del mes (objetivo, racha, niveles, ops).
   */
  portfolioHoldings?: FinancePortfolioHolding[];
  /**
   * Módulo Bitcoin (planificación / simulación).
   * No altera movimientos ni cartera; solo lee IBIT y guarda tenencia BTC/config.
   */
  bitcoin?: FinanceBitcoinModule;
  /** Última corrida del monitor automático (no destructivo). */
  monitorStatus?: FinanceMonitorStatus;
  /** Meta privada de lote con saldos de referencia; no altera cartera ni movimientos. */
  lotGoal?: import('./lotGoal').LotGoal;
};

export type MonthlyLevelResult = {
  level: number;
  title: string;
  message: string;
  nextTarget: string;
};
