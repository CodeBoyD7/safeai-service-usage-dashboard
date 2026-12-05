import sourceRows from "../service-usage.json" with { type: "json" };

export type UsageRecord = {
  date: string;
  service: string;
  region: string;
  requests: number;
  errors: number;
  p95_ms: number | null;
  cost_usd: number;
};

export type QualityFlag = "Duplicate row" | "Missing p95 latency" | "Negative cost" | "Unexpected service name" | "High error rate" | "High p95 latency";
export type UsageRow = UsageRecord & { flags: QualityFlag[] };

const EXPECTED_SERVICES = ["auth-api", "ledger", "media-resize", "notifications", "payments-api", "reports", "search", "web-gateway"];

export function annotateRows(records: UsageRecord[]): UsageRow[] {
  const exactCounts = new Map<string, number>();
  for (const row of records) {
    const key = `${row.date}|${row.service.toLowerCase()}|${row.region.toLowerCase()}`;
    const exact = `${key}|${row.requests}|${row.errors}|${row.p95_ms}|${row.cost_usd}`;
    exactCounts.set(exact, (exactCounts.get(exact) ?? 0) + 1);
  }

  return records.map((row) => {
    const key = `${row.date}|${row.service.toLowerCase()}|${row.region.toLowerCase()}`;
    const exact = `${key}|${row.requests}|${row.errors}|${row.p95_ms}|${row.cost_usd}`;
    const flags: QualityFlag[] = [];
    if ((exactCounts.get(exact) ?? 0) > 1) flags.push("Duplicate row");
    if (row.p95_ms === null) flags.push("Missing p95 latency");
    if (row.cost_usd < 0) flags.push("Negative cost");
    if (!EXPECTED_SERVICES.includes(row.service)) flags.push("Unexpected service name");
    if (row.requests > 0 && row.errors / row.requests > 0.02) flags.push("High error rate");
    if (row.p95_ms !== null && row.p95_ms > 1000) flags.push("High p95 latency");
    return { ...row, flags };
  });
}

const rawRows = sourceRows as UsageRecord[];
export const usageRows = annotateRows(rawRows);

export function getServices(records: UsageRecord[] = rawRows): string[] {
  return [...new Set(records.map((row) => row.service))].sort((a, b) => a.localeCompare(b));
}

export function filterRows(records: UsageRow[], service?: string, from?: string, to?: string): UsageRow[] {
  return records.filter((row) => (!service || row.service === service)
    && (!from || row.date >= from)
    && (!to || row.date <= to));
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function summarize(records: UsageRecord[]) {
  const requests = records.reduce((sum, row) => sum + row.requests, 0);
  const errors = records.reduce((sum, row) => sum + row.errors, 0);
  const latencyRows = records.filter((row) => row.p95_ms !== null);
  const averageP95Ms = latencyRows.length
    ? latencyRows.reduce((sum, row) => sum + (row.p95_ms ?? 0), 0) / latencyRows.length
    : null;
  return {
    totalRequests: requests,
    weightedErrorRate: requests ? errors / requests : 0,
    averageP95Ms,
    records: records.length,
  };
}

export function qualityCounts(records: UsageRow[]) {
  const counts: Record<string, number> = {};
  for (const row of records) for (const flag of row.flags) counts[flag] = (counts[flag] ?? 0) + 1;
  return counts;
}

export function usageApiResult(params: URLSearchParams, includeSummary = false) {
  const service = params.get("service") || undefined;
  const from = params.get("from") || undefined;
  const to = params.get("to") || undefined;
  if ((from && !isIsoDate(from)) || (to && !isIsoDate(to))) {
    return { status: 400, body: { error: "Dates must use YYYY-MM-DD format." } };
  }
  if (from && to && from > to) {
    return { status: 400, body: { error: "from must be on or before to." } };
  }
  if (service && !getServices().includes(service)) {
    return { status: 400, body: { error: "Unknown service filter." } };
  }
  const rows = filterRows(usageRows, service, from, to);
  if (includeSummary) {
    return { status: 200, body: { ...summarize(rows), quality: qualityCounts(rows) } };
  }
  return { status: 200, body: { rows, services: getServices() } };
}
