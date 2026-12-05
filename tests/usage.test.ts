import test from "node:test";
import assert from "node:assert/strict";
import { annotateRows, filterRows, isIsoDate, summarize, usageApiResult, usageRows, type UsageRecord } from "../lib/usage.ts";

const row = (overrides: Partial<UsageRecord> = {}): UsageRecord => ({
  date: "2026-10-01", service: "auth-api", region: "ap-south-1", requests: 100, errors: 2, p95_ms: 80, cost_usd: 1, ...overrides,
});

test("summary uses total request weights and ignores missing latency values", () => {
  const result = summarize([row({ requests: 100, errors: 1, p95_ms: 80 }), row({ service: "search", requests: 900, errors: 90, p95_ms: null })]);
  assert.equal(result.totalRequests, 1000);
  assert.equal(result.weightedErrorRate, 0.091);
  assert.equal(result.averageP95Ms, 80);
});

test("quality annotations retain and flag duplicate, missing latency, and negative cost rows", () => {
  const records = [row({ p95_ms: null, cost_usd: -4 }), row({ p95_ms: null, cost_usd: -4 })];
  const annotated = annotateRows(records);
  assert.equal(annotated.length, 2);
  for (const item of annotated) {
    assert.ok(item.flags.includes("Duplicate row"));
    assert.ok(item.flags.includes("Missing p95 latency"));
    assert.ok(item.flags.includes("Negative cost"));
    assert.ok(!item.flags.includes("Unexpected service name"));
  }
});

test("case variant service labels and operational thresholds are surfaced", () => {
  const annotated = annotateRows([row({ service: "Payments-API", requests: 100, errors: 3, p95_ms: 1100 })]);
  assert.ok(annotated[0].flags.includes("Unexpected service name"));
  assert.ok(annotated[0].flags.includes("High error rate"));
  assert.ok(annotated[0].flags.includes("High p95 latency"));
});

test("service filtering and dashboard summary use the same selected source rows", () => {
  const selected = filterRows(usageRows, "search");
  assert.equal(selected.length, 30);
  assert.ok(selected.every((item) => item.service === "search"));
  const totals = summarize(selected);
  assert.equal(totals.records, selected.length);
  assert.equal(totals.totalRequests, selected.reduce((sum, item) => sum + item.requests, 0));
  assert.equal(filterRows(usageRows, "Payments-API").length, 1);
  assert.equal(filterRows(usageRows, "payments-api").length, 31);
});

test("supplied file anomalies are all surfaced and invalid calendar dates are rejected", () => {
  const flagged = usageRows.flatMap((item) => item.flags.map((flag) => ({ item, flag })));
  assert.equal(flagged.filter(({ flag }) => flag === "Duplicate row").length, 2);
  assert.equal(flagged.filter(({ flag }) => flag === "Missing p95 latency").length, 2);
  assert.equal(flagged.filter(({ flag }) => flag === "Negative cost").length, 1);
  assert.equal(flagged.filter(({ flag }) => flag === "Unexpected service name").length, 1);
  assert.ok(isIsoDate("2026-10-31"));
  assert.ok(!isIsoDate("2026-02-30"));
  assert.ok(!isIsoDate("not-a-date"));
});

test("API payloads share filters, return expected summaries, and reject invalid queries", () => {
  const records = usageApiResult(new URLSearchParams("service=search&from=2026-10-01&to=2026-10-30"));
  assert.equal(records.status, 200);
  assert.equal((records.body as { rows: unknown[] }).rows.length, 30);

  const summary = usageApiResult(new URLSearchParams("service=search"), true);
  assert.equal(summary.status, 200);
  assert.equal((summary.body as { totalRequests: number }).totalRequests, 6930654);
  assert.ok("quality" in summary.body);

  assert.equal(usageApiResult(new URLSearchParams("service=missing")).status, 400);
  assert.equal(usageApiResult(new URLSearchParams("from=2026-02-30")).status, 400);
  assert.equal(usageApiResult(new URLSearchParams("from=2026-10-20&to=2026-10-01")).status, 400);
});
