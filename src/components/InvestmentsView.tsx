import React, { useEffect, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell, LabelList } from 'recharts';
import { FileSpreadsheet, ExternalLink, AlertCircle, TrendingUp, TrendingDown } from 'lucide-react';

// Mirrors the "Mesinovic Investments Dashboard" Excel workbook.
// The data comes from public/data/investments.json, produced by scripts/export_investments.py.

interface StockRow {
  rank: number;
  ticker: string;
  name: string;
  exchange: string;
  country: string;
  sector: string;
  currency: string;
  price: number;
  marketCapBn: number;
  marketCapUsdBn?: number;
  change: number | null;
  share: number | null;
}

interface StockSection {
  title: string;
  subtitle: string;
  capCurrency: 'USD' | 'AUD';
  changeLabel: string;
  rows: StockRow[];
}

interface EtfRow {
  rank: number;
  ticker: string;
  name: string;
  category: string;
  expenseRatio: number | null;
  aumBn: number | null;
  ytdReturn: number;
}

interface InvestmentsData {
  asOf: string;
  audUsd: number;
  exportedAt: string;
  workbook?: string;
  us: StockSection;
  asx: StockSection;
  world: StockSection;
  etfs: { title: string; subtitle: string; rows: EtfRow[] };
  sources: { sheet: string; source: string; url: string; asOf: string; notes: string }[];
}

const pct = (v: number | null | undefined, digits = 1) =>
  v === null || v === undefined ? '—' : `${v > 0 ? '+' : ''}${(v * 100).toFixed(digits)}%`;
const num = (v: number, digits = 0) => v.toLocaleString('en-AU', { minimumFractionDigits: digits, maximumFractionDigits: digits });

const ChangeCell: React.FC<{ value: number | null }> = ({ value }) => {
  if (value === null) return <span className="text-slate-500">—</span>;
  const up = value >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span className={`inline-flex items-center gap-1 font-bold ${up ? 'text-emerald-400' : 'text-rose-400'}`}>
      <Icon className="w-3 h-3" />
      {pct(value)}
    </span>
  );
};

const StockTable: React.FC<{ section: StockSection; accent: string }> = ({ section, accent }) => {
  const capPrefix = section.capCurrency === 'AUD' ? 'A$' : 'US$';
  const max = Math.max(...section.rows.map((r) => r.marketCapBn));
  return (
    <div className="bg-[#0b0f19] border border-slate-800 rounded-xl p-4 shadow-xl">
      <div className="flex items-baseline justify-between mb-1">
        <h3 className="text-sm font-bold text-white">{section.title}</h3>
      </div>
      <div className="text-[10px] font-mono text-slate-500 mb-3">{section.subtitle}</div>
      <table className="w-full text-xs">
        <thead>
          <tr className="text-[10px] uppercase tracking-wide text-slate-400 border-b border-slate-800">
            <th className="text-left py-1.5 w-6">#</th>
            <th className="text-left">Company</th>
            <th className="text-right">Price</th>
            <th className="text-right w-36">Mkt cap ({capPrefix}bn)</th>
            <th className="text-right">{section.changeLabel.replace(' Change', '')}</th>
          </tr>
        </thead>
        <tbody>
          {section.rows.map((r) => (
            <tr key={r.ticker} className="border-b border-slate-800/60 hover:bg-slate-800/30">
              <td className="py-2 text-slate-500 font-mono">{r.rank}</td>
              <td>
                <div className="font-bold text-white font-mono">{r.ticker}</div>
                <div className="text-[10px] text-slate-400">{r.name} · {r.country}</div>
              </td>
              <td className="text-right font-mono text-slate-200">
                {num(r.price, r.price >= 10000 ? 0 : 2)} <span className="text-[9px] text-slate-500">{r.currency}</span>
              </td>
              <td className="text-right font-mono text-slate-200">
                <div className="flex items-center justify-end gap-2">
                  <div className="h-1.5 rounded-full bg-slate-800 w-16 overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${(r.marketCapBn / max) * 100}%`, background: accent }} />
                  </div>
                  {num(r.marketCapBn)}
                </div>
              </td>
              <td className="text-right font-mono">
                <ChangeCell value={r.change} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export const InvestmentsView: React.FC = () => {
  const [data, setData] = useState<InvestmentsData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/data/investments.json', { cache: 'no-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(setData)
      .catch((e) => setError(String(e)));
  }, []);

  if (error) {
    return (
      <div className="flex items-center gap-2 text-rose-300 text-sm font-mono p-6">
        <AlertCircle className="w-4 h-4" /> Could not load investments data ({error}).
      </div>
    );
  }
  if (!data) return <div className="text-slate-400 text-sm font-mono p-6">Loading investments dashboard…</div>;

  const sum = (s: StockSection) => s.rows.reduce((a, r) => a + r.marketCapBn, 0);
  const bestEtf = [...data.etfs.rows].sort((a, b) => b.ytdReturn - a.ytdReturn)[0];
  const asxUsd = data.asx.rows.reduce((a, r) => a + (r.marketCapUsdBn ?? 0), 0);

  const tiles = [
    { label: 'US top 5 · combined market cap', value: `US$${(sum(data.us) / 1000).toFixed(2)}T`, sub: `Led by ${data.us.rows[0]?.name}`, color: '#3b82f6' },
    { label: 'ASX top 5 · combined market cap', value: `A$${num(sum(data.asx))}B`, sub: `≈ US$${num(asxUsd)}B · led by ${data.asx.rows[0]?.ticker}`, color: '#10b981' },
    { label: 'World (ex-US) top 5 · market cap', value: `US$${(sum(data.world) / 1000).toFixed(2)}T`, sub: `Led by ${data.world.rows[0]?.name}`, color: '#8b5cf6' },
    { label: 'Best ETF · 2026 YTD return', value: pct(bestEtf?.ytdReturn), sub: `${bestEtf?.ticker} · ${bestEtf?.name}`, color: '#c9a227' },
  ];

  const etfChart = data.etfs.rows.map((r) => ({ ticker: r.ticker, ytd: +(r.ytdReturn * 100).toFixed(1) }));

  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-r from-[#0b1f3a] to-[#16325c] border border-slate-800 rounded-xl p-5 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-white tracking-tight">Investments Dashboard</h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Top 5 stocks in the US, Australia and the world, plus 2026's best-performing ETFs.
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-mono text-amber-200 bg-black/20 border border-amber-500/30 rounded-lg px-3 py-1.5">
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Mirrored from {data.workbook ?? 'Excel workbook'} · data as of {data.asOf}
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
          {tiles.map((t) => (
            <div key={t.label} className="bg-black/25 rounded-lg p-3 border-t-2" style={{ borderColor: t.color }}>
              <div className="text-[9px] uppercase tracking-wider text-slate-400 font-bold">{t.label}</div>
              <div className="text-2xl font-extrabold text-white font-mono mt-1">{t.value}</div>
              <div className="text-[10px] text-slate-400 mt-0.5 truncate">{t.sub}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <StockTable section={data.us} accent="#3b82f6" />
        <StockTable section={data.asx} accent="#10b981" />
        <StockTable section={data.world} accent="#8b5cf6" />

        <div className="bg-[#0b0f19] border border-slate-800 rounded-xl p-4 shadow-xl">
          <h3 className="text-sm font-bold text-white">{data.etfs.title}</h3>
          <div className="text-[10px] font-mono text-slate-500 mb-3">{data.etfs.subtitle}</div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={etfChart} layout="vertical" margin={{ left: 4, right: 48, top: 0, bottom: 0 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="ticker" width={48} tick={{ fill: '#cbd5e1', fontSize: 11, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: 'rgba(148,163,184,0.08)' }}
                  contentStyle={{ background: '#0f172a', border: '1px solid #334155', fontSize: 11 }}
                  formatter={(v) => [`+${Number(v).toFixed(1)}%`, 'YTD']}
                />
                <Bar dataKey="ytd" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                  {etfChart.map((_, i) => (
                    <Cell key={i} fill={i === 0 ? '#e0b93a' : '#c9a227'} fillOpacity={1 - i * 0.05} />
                  ))}
                  <LabelList dataKey="ytd" position="right" formatter={(v) => `+${Number(v).toFixed(1)}%`} style={{ fill: '#f8fafc', fontSize: 10, fontFamily: 'JetBrains Mono' }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <table className="w-full text-[11px] mt-2">
            <tbody>
              {data.etfs.rows.slice(0, 5).map((r) => (
                <tr key={r.ticker} className="border-b border-slate-800/60">
                  <td className="py-1 font-mono font-bold text-white w-14">{r.ticker}</td>
                  <td className="text-slate-400">{r.name}</td>
                  <td className="text-right font-mono text-slate-400">{r.expenseRatio !== null ? `${(r.expenseRatio * 100).toFixed(2)}%` : '—'} fee</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-[#0b0f19] border border-slate-800 rounded-xl p-4 text-[10px] text-slate-500 font-mono space-y-1">
        <div className="text-slate-300 font-bold text-[11px] mb-1">Sources</div>
        {data.sources.map((s) => (
          <div key={s.url + s.sheet}>
            {s.sheet}:{' '}
            <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline inline-flex items-center gap-0.5">
              {s.source} <ExternalLink className="w-2.5 h-2.5" />
            </a>{' '}
            · {s.asOf}
          </div>
        ))}
        <div className="pt-2 italic">For information only, not financial advice. Delayed third-party snapshots.</div>
      </div>
    </div>
  );
};
