"use client";

import { useEffect, useMemo, useState } from "react";

type Row = { date: string; service: string; region: string; requests: number; errors: number; p95_ms: number | null; cost_usd: number; flags: string[] };
type Summary = { totalRequests: number; weightedErrorRate: number; averageP95Ms: number | null; records: number; quality: Record<string, number> };
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const integer = new Intl.NumberFormat("en-US");

export default function Dashboard() {
  const [service, setService] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [services, setServices] = useState<string[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const query = service ? `?service=${encodeURIComponent(service)}` : "";
    setLoading(true);
    Promise.all([fetch(`/api/usage${query}`).then(async (r) => { if (!r.ok) throw new Error("Could not load usage records."); return r.json(); }), fetch(`/api/usage/summary${query}`).then(async (r) => { if (!r.ok) throw new Error("Could not load summary."); return r.json(); })])
      .then(([data, totals]) => { setRows(data.rows); setServices(data.services); setSummary(totals); setError(""); })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [service]);

  const dates = useMemo(() => [...new Set(rows.map((row) => row.date))].sort((a, b) => b.localeCompare(a)), [rows]);
  const byDate = useMemo(() => dates.map((date) => ({ date, items: rows.filter((row) => row.date === date) })), [dates, rows]);
  const flagCount = summary ? Object.values(summary.quality).reduce((a, b) => a + b, 0) : 0;

  return <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
    <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-indigo-600">Operations overview</p><h1 className="text-3xl font-bold tracking-tight text-slate-950">Service usage</h1><p className="mt-2 text-sm text-slate-500">Daily traffic, reliability and data quality - October 2026</p></div>
      <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-600">Filter by service<select value={service} onChange={(e) => setService(e.target.value)} className="min-w-52 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 shadow-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"><option value="">All services</option>{services.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>
    </header>

    {error && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
    <section aria-label="Key performance indicators" className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Kpi label="Total requests" value={summary ? integer.format(summary.totalRequests) : "-"} note={`${summary?.records ?? 0} service-day records`} accent="indigo" />
      <Kpi label="Weighted error rate" value={summary ? `${(summary.weightedErrorRate * 100).toFixed(2)}%` : "-"} note="Total errors - total requests" accent="rose" />
      <Kpi label="Average p95 latency" value={summary?.averageP95Ms == null ? "-" : `${Math.round(summary.averageP95Ms)} ms`} note="Mean of available daily service p95 values" accent="amber" />
    </section>

    <section className="mb-6 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm sm:px-5"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-slate-800">Data quality review</p><p className="text-xs text-slate-500">Source rows remain unchanged - {loading ? "Checking-" : `${flagCount} flagged observations`}</p></div>
      <div className="mt-3 flex flex-wrap gap-2">{summary && Object.entries(summary.quality).map(([name, count]) => <span key={name} className={`rounded-full px-2.5 py-1 text-xs font-medium ${name === "High error rate" || name === "High p95 latency" || name === "Negative cost" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-700"}`}>{name}: {count}</span>)}{summary && !flagCount && <span className="text-xs text-slate-500">No quality flags for this selection.</span>}</div>
      <p className="mt-3 text-[11px] leading-relaxed text-slate-500">Review thresholds: error rate above 2% or p95 above 1,000 ms. These are dashboard heuristics, not source corrections.</p>
    </section>

    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-1 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"><div><h2 className="font-semibold text-slate-900">Daily usage records</h2><p className="mt-1 text-xs text-slate-500">One row per source record, newest dates first. Duplicate rows are retained and flagged.</p></div><span className="text-xs text-slate-500">{loading ? "Loading-" : `${rows.length} rows`}</span></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[950px] border-collapse text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr>{["Date", "Service", "Region", "Requests", "Errors", "Error rate", "p95", "Cost", "Review flags"].map((h) => <th key={h} className="px-4 py-3 font-semibold first:pl-5">{h}</th>)}</tr></thead>
        {byDate.map(({ date, items }) => <tbody key={date} className="divide-y divide-slate-100">{items.map((row, idx) => <tr key={`${date}-${row.service}-${idx}`} className={row.flags.length ? "bg-amber-50/40 hover:bg-amber-50" : "hover:bg-slate-50/70"}>
          <td className="whitespace-nowrap px-4 py-3 pl-5 tabular-nums text-slate-600">{row.date}</td><td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">{row.service}</td><td className="whitespace-nowrap px-4 py-3 text-slate-600">{row.region}</td><td className="px-4 py-3 text-right tabular-nums">{integer.format(row.requests)}</td><td className="px-4 py-3 text-right tabular-nums">{integer.format(row.errors)}</td><td className="px-4 py-3 text-right tabular-nums">{row.requests ? `${(row.errors / row.requests * 100).toFixed(2)}%` : "-"}</td><td className="px-4 py-3 text-right tabular-nums">{row.p95_ms === null ? <span className="font-semibold text-amber-700">Missing</span> : `${integer.format(row.p95_ms)} ms`}</td><td className={`px-4 py-3 text-right tabular-nums ${row.cost_usd < 0 ? "font-semibold text-red-700" : ""}`}>{usd.format(row.cost_usd)}</td><td className="px-4 py-3"><div className="flex max-w-80 flex-wrap gap-1">{row.flags.length ? row.flags.map((flag) => <span key={flag} className="whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-900">{flag}</span>) : <span className="text-xs text-slate-300">-</span>}</div></td>
        </tr>)}</tbody>)}
        {!loading && rows.length === 0 && <tbody><tr><td colSpan={9} className="px-5 py-12 text-center text-sm text-slate-500">No records match this service.</td></tr></tbody>}
      </table></div>
    </section>
    <footer className="mt-4 flex flex-col justify-between gap-1 text-[11px] text-slate-400 sm:flex-row"><span>Dataset: October 1-30, 2026</span><span>Average p95 excludes missing measurements; weighted error rate uses request totals.</span></footer>
  </main>;
}

function Kpi({ label, value, note, accent }: { label: string; value: string; note: string; accent: string }) {
  const colors: Record<string, string> = { indigo: "bg-indigo-500", rose: "bg-rose-500", amber: "bg-amber-500" };
  return <article className="relative overflow-hidden rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><span className={`absolute inset-y-0 left-0 w-1 ${colors[accent]}`} /><p className="text-sm font-medium text-slate-500">{label}</p><p className="mt-3 text-3xl font-bold tracking-tight text-slate-950">{value}</p><p className="mt-2 text-xs text-slate-400">{note}</p></article>;
}
