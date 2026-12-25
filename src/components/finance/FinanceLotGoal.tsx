import { useEffect, useMemo, useState } from 'react';
import { House, Pencil, RefreshCw } from 'lucide-react';
import type { FinanceEntry } from '@/lib/finance/types';
import { fetchFinancePrices, type FinancePricesMap } from '@/lib/finance/financePrices';
import { lotValuation, normalizeLotGoal, type LotGoal } from '@/lib/finance/lotGoal';

type Props = { goal?: LotGoal; entries: FinanceEntry[]; onChange: (goal: LotGoal) => void };
const usd = (n: number) => 'USD ' + Math.round(n).toLocaleString('es-AR');
const today = () => new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Argentina/Mendoza', year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date());
type Draft = { first: string; target: string; date: string; ibit: string; price: string; mep: string; coins: string };
function toDraft(goal?: LotGoal): Draft {
  return { first: String(goal?.firstTargetUsd ?? 20000), target: String(goal?.targetUsd ?? 30000),
    date: goal?.balanceDate ?? today(), ibit: String(goal?.ibitQuantity ?? ''), price: String(goal?.ibitReferenceArs ?? ''),
    mep: String(goal?.mepReference ?? ''), coins: goal?.coins.map(c => [c.ticker, c.quantity, c.referenceUsd ?? ''].join(' ').trim()).join('\n') ?? '' };
}
const parseNum = (s: string) => Number(s.replace(',', '.'));
function fromDraft(draft: Draft): LotGoal | undefined {
  const coins: LotGoal['coins'] = [];
  for (const raw of draft.coins.split('\n').filter(s => s.trim())) {
    const [ticker, qty, price, ...rest] = raw.trim().split(/\s+/);
    if (!ticker || !qty || rest.length) return undefined;
    coins.push({ ticker: ticker.toUpperCase(), quantity: parseNum(qty), referenceUsd: price ? parseNum(price) : undefined });
  }
  return normalizeLotGoal({ firstTargetUsd: parseNum(draft.first), targetUsd: parseNum(draft.target),
    balanceDate: draft.date, ibitQuantity: parseNum(draft.ibit), ibitReferenceArs: parseNum(draft.price),
    mepReference: parseNum(draft.mep), coins });
}
const inputClass = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-700';

export function FinanceLotGoal({ goal: raw, entries, onChange }: Props) {
  const goal = useMemo(() => normalizeLotGoal(raw), [raw]);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => toDraft(goal));
  const [error, setError] = useState('');
  const [prices, setPrices] = useState<FinancePricesMap>({});
  const [mep, setMep] = useState<number | null>(null);
  const [wideMepSpread, setWideMepSpread] = useState(false);
  const [fetchedAt, setFetchedAt] = useState('');
  const [loading, setLoading] = useState(false);
  const [reload, setReload] = useState(0);
  const tickers = goal ? ['IBIT', ...goal.coins.filter(c => c.ticker !== 'USDT' && c.quantity > 0).map(c => c.ticker + '-USD')].join(',') : '';
  useEffect(() => {
    if (!tickers) return;
    let cancelled = false;
    const update = async () => {
      setLoading(true);
      const [quotes, exchange] = await Promise.all([
        fetchFinancePrices(tickers.split(',')),
        fetch('https://dolarapi.com/v1/dolares/bolsa', { signal: AbortSignal.timeout(6000), headers: { Accept: 'application/json' } })
          .then(r => r.ok ? r.json() : null).catch(() => null)
      ]);
      if (cancelled) return;
      setPrices(quotes.prices);
      setFetchedAt(quotes.fetchedAt);
      // La planilla usa la referencia MEP compra; no es un precio ejecutable.
      const rate = exchange?.compra;
      const sale = exchange?.venta;
      setWideMepSpread(typeof rate === 'number' && rate > 0 && typeof sale === 'number' && sale / rate > 1.05);
      setMep(typeof rate === 'number' && Number.isFinite(rate) && rate > 0 ? rate : null);
      setLoading(false);
    };
    void update();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void update(); }, 300000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [tickers, reload]);
  const value = goal ? lotValuation(goal, entries, prices, mep) : null;
  const percent = goal && value ? Math.min(100, value.totalUsd / goal.targetUsd * 100) : 0;
  const milestonePercent = goal && value ? Math.min(100, value.totalUsd / goal.firstTargetUsd * 100) : 0;
  const startEdit = () => { setDraft(toDraft(goal)); setError(''); setEditing(true); };
  const field = (key: keyof Draft, label: string, type = 'text') => (
    <label className="block text-xs font-semibold text-slate-700">{label}
      <input className={inputClass + ' mt-1'} type={type} inputMode={type === 'date' ? undefined : 'decimal'} value={draft[key]}
        onChange={e => setDraft(prev => ({ ...prev, [key]: e.target.value }))} />
    </label>
  );
  return <section className="overflow-hidden rounded-3xl border border-emerald-200 bg-white shadow-sm" aria-label="Mi lote propio">
    <div className="bg-[#12372a] px-5 py-5 text-white sm:px-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/10"><House size={24} aria-hidden /></span>
          <div><p className="text-[11px] font-bold tracking-widest text-emerald-200 uppercase">Mi sueño · 2029</p>
            <h2 className="text-xl font-extrabold leading-tight">Mi lote propio</h2>
            <p className="mt-1 text-xs text-emerald-100">Un lugar para disfrutar. Mendoza.</p></div>
        </div>
        <button type="button" onClick={startEdit} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white/10 px-3 text-xs font-semibold hover:bg-white/20">
          <Pencil size={15} aria-hidden /> {goal ? 'Editar objetivo' : 'Configurar objetivo'}
        </button>
      </div>
      {goal && value ? <div className="mt-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <p className="text-3xl font-extrabold tabular-nums">{usd(value.totalUsd)}</p>
          <span className="text-sm font-bold text-emerald-100">{value.incomplete ? 'Parcial · ' : ''}{percent.toFixed(0)}% de {usd(goal.targetUsd)}</span>
        </div>
        <div className="mt-3 h-3.5 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Avance del proyecto completo" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}>
          <div className="h-full rounded-full bg-emerald-300 transition-[width] duration-700 motion-reduce:transition-none" style={{ width: percent + '%' }} />
        </div>
        <p className="mt-3 text-sm text-emerald-100">{value.totalUsd >= goal.targetUsd && !value.incomplete ? '¡Alcanzaste el valor de referencia!' : 'Faltan ' + usd(Math.max(0, goal.targetUsd - value.totalUsd)) + ' para el proyecto completo.'}</p>
      </div> : <p className="mt-5 text-sm text-emerald-100">Primera etapa: USD 20.000 · Proyecto completo: USD 30.000. Configurá tus saldos de IBIT y Binance para ver el progreso real.</p>}
    </div>
    {goal && value ? <div className="grid gap-4 px-5 py-4 sm:px-7">
      <div className="flex items-center justify-between gap-3 text-sm"><span className="font-bold text-slate-800">Primera etapa · {usd(goal.firstTargetUsd)}</span><span className="font-black text-emerald-800">{milestonePercent.toFixed(0)}%</span></div>
      <div className="h-2 rounded-full bg-emerald-50" role="progressbar" aria-label="Primera etapa" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(milestonePercent)}><div className="h-full rounded-full bg-emerald-600 transition-[width] duration-700 motion-reduce:transition-none" style={{ width: milestonePercent + '%' }} /></div>
      <div className="grid grid-cols-2 gap-3"><div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">IBIT · Balanz</p><p className="mt-1 text-base font-extrabold text-slate-900">{usd(value.ibitUsd)}</p></div>
      <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Binance</p><p className="mt-1 text-base font-extrabold text-slate-900">{usd(value.binanceUsd)}</p></div></div>
      <div className="flex items-start justify-between gap-3"><p className="text-xs leading-relaxed text-slate-600">Saldos al {goal.balanceDate.split('-').reverse().join('/')} + movimientos nuevos de IBIT. Binance se actualiza por cotización, no por saldo. {loading ? 'Actualizando precios…' : value.incomplete ? 'Faltan datos de valoración.' : value.estimated ? 'Se usan referencias guardadas si una fuente no responde.' : fetchedAt ? 'Cotizaciones consultadas: ' + new Date(fetchedAt).toLocaleTimeString('es-AR', {hour:'2-digit',minute:'2-digit'}) + '.' : ''} Valor estimado (Dólar MEP compra y USDT); no es un precio ejecutable ni dinero asegurado. {wideMepSpread ? 'La brecha del MEP supera el 5%: verificá el tipo de cambio antes de convertir.' : ''}</p>
        <button type="button" disabled={loading} onClick={() => setReload(n => n + 1)} aria-label="Actualizar cotizaciones del objetivo" className="shrink-0 rounded-xl border border-slate-200 p-2.5 text-slate-600 disabled:opacity-40"><RefreshCw size={16} className={loading ? 'animate-spin motion-reduce:animate-none' : ''} /></button>
      </div>
    </div> : null}
    {editing ? <form className="space-y-4 border-t border-emerald-100 px-5 py-5 sm:px-7" onSubmit={e => {
      e.preventDefault(); const next = fromDraft(draft); if (!next) { setError('Revisá los montos, la fecha y las filas de Binance. Un símbolo por fila, sin separadores de miles.'); return; }
      onChange(next); setError(''); setEditing(false);
    }}>
      <div className="grid gap-3 sm:grid-cols-2">
        {field('first','Primera etapa (USD)')}{field('target','Proyecto completo (USD)')}
        {field('date','Fecha de corte de posiciones','date')}{field('ibit','Nominales IBIT totales al corte')}
        {field('price','Precio IBIT ARS de referencia')}{field('mep','Dólar MEP ARS de referencia')}
      </div>
      <label className="block text-xs font-semibold text-slate-700">Saldos Binance (símbolo, cantidad, precio USD de referencia opcional)
        <textarea rows={5} className={inputClass + ' mt-1 font-mono'} value={draft.coins} onChange={e => setDraft(prev => ({ ...prev, coins: e.target.value }))} placeholder={'BTC 0.01 50000\nETH 0.1 1700'} />
      </label>
      <p className="text-xs text-slate-600">Un activo por línea, separados por espacios. Al editar los nominales, actualizá también la fecha de corte. Los movimientos de IBIT posteriores se incorporan sin duplicar el saldo anterior. El objetivo se guarda en tu cuenta privada.</p>
      {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
      <div className="flex flex-wrap gap-3"><button type="submit" className="rounded-xl bg-[#12372a] px-4 py-3 text-sm font-bold text-white">Guardar objetivo</button><button type="button" onClick={() => {setEditing(false); setError('');}} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700">Cancelar</button></div>
    </form> : null}
  </section>;
}
