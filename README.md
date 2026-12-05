# Service Usage Dashboard

A small Next.js App Router dashboard for the supplied `service-usage.json` dataset. It includes an API, service filtering, three operational KPIs, a daily record table, and visible data-quality flags. Source values are displayed as supplied; rows are not deduplicated or corrected.

## Run

```bash
npm run dev
```

Requires Node.js 20.9 or newer and npm. From a clean checkout, install the locked dependencies once:

```bash
npm ci
```

Then the one command to run the app is:

```bash
npm run dev
```

Open the local URL printed by Next.js (usually `http://localhost:3000`). The test script uses Node's built-in TypeScript stripping and requires Node.js 22.6 or newer.

## API

- `GET /api/usage?service=search` returns matching source rows with quality flags. Optional `from` and `to` filters use `YYYY-MM-DD`. Service labels are matched exactly, so the suspicious `Payments-API` label can be inspected separately from `payments-api`.
- `GET /api/usage/summary?service=search` returns total requests, weighted error rate, average available p95 measurement, and quality-flag counts.

Unknown services or invalid date ranges return HTTP 400.

## KPI and quality notes

- Weighted error rate is total errors divided by total requests.
- The latency card is the arithmetic mean of available daily per-service p95 values. It is not a recomputed overall request percentile because raw latency samples are not provided.
- Duplicate rows are retained and flagged. Missing latency stays null, negative costs are shown as supplied, and the `Payments-API` casing anomaly is surfaced.
- Error rates above 2% and p95 values above 1,000 ms receive review flags. These are simple dashboard heuristics.

## Verify

Run the focused checks with `npm test`.
