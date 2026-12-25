import { describe, expect, it } from 'vitest';
import { lotIbitQuantity, lotValuation, normalizeLotGoal, type LotGoal } from './lotGoal';
import type { FinanceEntry } from './types';
const goal: LotGoal = { firstTargetUsd: 1000, targetUsd: 2000, balanceDate: '2026-01-01',
  ibitQuantity: 10, ibitReferenceArs: 100, mepReference: 1000, coins: [
    {ticker:'BTC',quantity:0.1,referenceUsd:100}, {ticker:'ETH',quantity:1,referenceUsd:200}
  ] };
const entry = (date: string, units?: number, type: FinanceEntry['type'] = 'investment'): FinanceEntry => ({
  id: date, ticker:'IBIT', amount:100, month:'2026-01', type, createdAt: date+'T12:00:00Z', estimatedUnits:units
});
describe('lot goal', () => {
  it('does not double count earlier purchases; includes later purchases and sales', () => {
    expect(lotIbitQuantity(goal,[entry('2025-12-31', 20), entry('2026-01-01', 9), entry('2026-01-02', 2), entry('2026-01-03',1,'investment_sale')])).toEqual({quantity:11,incomplete:false});
  });
  it('marks a new IBIT transaction with unknown units as incomplete', () => {
    expect(lotIbitQuantity(goal,[entry('2026-01-03')]).incomplete).toBe(true);
  });
  it('uses explicit reference quotes if current data is missing', () => {
    expect(lotValuation(goal,[],{},null)).toMatchObject({ibitUsd:1,binanceUsd:210,totalUsd:211,estimated:true,incomplete:false});
  });
  it('uses live quotes with ARS only for the CEDEAR, and USD for each coin', () => {
    const mk = (ticker:string,price:number,currency:string) => ({ticker,price,currency,exchange:'test',source:'binance' as const,fetchedAt:'',url:''});
    expect(lotValuation(goal,[],{IBIT:mk('IBIT',200,'ARS'),'BTC-USD':mk('BTC-USD',200,'USD'),'ETH-USD':mk('ETH-USD',300,'USD')},1000)).toMatchObject({ibitUsd:2,binanceUsd:320,totalUsd:322,estimated:false,incomplete:false});
    expect(lotValuation(goal,[],{IBIT:mk('IBIT',200,'USD')},1000).ibitUsd).toBe(1);
  });
  it('rejects duplicate assets and invalid goals', () => {
    expect(normalizeLotGoal({...goal,coins:[...goal.coins,goal.coins[0]]})).toBeUndefined();
    expect(normalizeLotGoal({...goal,targetUsd:1})).toBeUndefined();
  });
});
