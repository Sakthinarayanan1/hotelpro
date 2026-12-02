import type { LedgerEntry, StockOutlet } from "@/types";

export const STOCK_LOCATIONS: StockOutlet[] = ["Main Store", "Outlet A", "Outlet B"];

// ---------------------------------------------------------------------------
// Ordering & running balance
// ---------------------------------------------------------------------------

export function entryMoment(entry: LedgerEntry) {
  return `${entry.date}T${entry.time ?? "00:00"}`;
}

/** Chronological order (date, then time). Array order breaks exact ties. */
export function sortChronologically(entries: LedgerEntry[]): LedgerEntry[] {
  return entries.slice().sort((a, b) => {
    const am = entryMoment(a);
    const bm = entryMoment(b);
    if (am === bm) return 0;
    return am < bm ? -1 : 1;
  });
}

export interface LedgerRow extends LedgerEntry {
  /** Total stock (store + outlets) after this movement */
  balance: number;
}

/**
 * Rebuilds the running balance from the movement quantities rather than
 * trusting stored values, so back-dated receipts and imports cannot corrupt
 * the reported balance.
 */
export function withRunningBalance(entries: LedgerEntry[]): LedgerRow[] {
  let balance = 0;
  return sortChronologically(entries).map((entry) => {
    balance += entry.qtyIn - entry.qtyOut;
    return { ...entry, balance };
  });
}

// ---------------------------------------------------------------------------
// Summary cards
// ---------------------------------------------------------------------------

export interface MovementSummary {
  opening: number;
  /** Purchases, direct stock-in and purchase-return reversals */
  stockIn: number;
  /** Issues, consumption and department issues */
  stockOut: number;
  /** Net of positive and negative adjustments */
  adjustments: number;
  transferIn: number;
  transferOut: number;
  /** Opening + Stock IN - Stock OUT + Adjustments */
  calculated: number;
  transactions: number;
  firstDate: string | null;
  lastDate: string | null;
}

export function summarizeMovement(entries: LedgerEntry[]): MovementSummary {
  const summary: MovementSummary = {
    opening: 0,
    stockIn: 0,
    stockOut: 0,
    adjustments: 0,
    transferIn: 0,
    transferOut: 0,
    calculated: 0,
    transactions: 0,
    firstDate: null,
    lastDate: null,
  };

  for (const entry of entries) {
    if (!summary.firstDate || entry.date < summary.firstDate) summary.firstDate = entry.date;
    if (!summary.lastDate || entry.date > summary.lastDate) summary.lastDate = entry.date;

    if (entry.type === "Opening Balance") {
      summary.opening += entry.qtyIn;
      continue;
    }
    summary.transactions += 1;
    if (entry.type === "Transfer In") summary.transferIn += entry.qtyIn;
    else if (entry.type === "Transfer Out") summary.transferOut += entry.qtyOut;
    else if (entry.type === "Adjustment") summary.adjustments += entry.qtyIn - entry.qtyOut;
    else if (entry.type === "Stock In" || entry.type === "Reversal") summary.stockIn += entry.qtyIn;
    else if (entry.type === "Stock Out") summary.stockOut += entry.qtyOut;
  }

  summary.calculated =
    summary.opening + summary.stockIn - summary.stockOut + summary.adjustments;
  return summary;
}

// ---------------------------------------------------------------------------
// Store / outlet breakdown
// ---------------------------------------------------------------------------

export interface LocationMovement {
  location: StockOutlet;
  opening: number;
  stockIn: number;
  stockOut: number;
  current: number;
}

export function locationBreakdown(entries: LedgerEntry[]): LocationMovement[] {
  return STOCK_LOCATIONS.map((location) => {
    let opening = 0;
    let stockIn = 0;
    let stockOut = 0;
    for (const entry of entries) {
      if ((entry.location ?? "Main Store") !== location) continue;
      if (entry.type === "Opening Balance") {
        opening += entry.qtyIn;
        continue;
      }
      stockIn += entry.qtyIn;
      stockOut += entry.qtyOut;
    }
    return { location, opening, stockIn, stockOut, current: opening + stockIn - stockOut };
  });
}

// ---------------------------------------------------------------------------
// Daily movement series for the chart
// ---------------------------------------------------------------------------

export interface DailyMovement {
  date: string;
  label: string;
  stockIn: number;
  stockOut: number;
  balance: number;
}

function parseUtc(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
}

function toIso(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function addDaysISO(date: string, days: number) {
  const next = parseUtc(date);
  next.setUTCDate(next.getUTCDate() + days);
  return toIso(next);
}

export function daysBetweenISO(start: string, end: string) {
  const diff = parseUtc(end).getTime() - parseUtc(start).getTime();
  return Math.round(diff / 86_400_000);
}

export function shortDate(date: string) {
  const d = parseUtc(date);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });
}

export function formatDateLong(date: string) {
  return parseUtc(date).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Daily stock-in, stock-out and closing balance for a date range.
 * Opening balances and internal transfers are excluded from the IN/OUT bars
 * (a transfer is not a purchase or consumption), but still move the balance.
 */
export function buildDailySeries(
  entries: LedgerEntry[],
  start: string,
  end: string
): DailyMovement[] {
  if (!start || !end || start > end) return [];
  const sorted = sortChronologically(entries);

  const byDate = new Map<string, { in: number; out: number; balance: number }>();
  let balance = 0;
  let openingBalance = 0;

  for (const entry of sorted) {
    balance += entry.qtyIn - entry.qtyOut;
    if (entry.date < start) {
      openingBalance = balance;
      continue;
    }
    const record = byDate.get(entry.date) ?? { in: 0, out: 0, balance: 0 };
    const isOpening = entry.type === "Opening Balance";
    const isTransfer = entry.type === "Transfer In" || entry.type === "Transfer Out";
    if (!isOpening && !isTransfer) {
      record.in += entry.qtyIn;
      record.out += entry.qtyOut;
    }
    record.balance = balance;
    byDate.set(entry.date, record);
  }

  const rows: DailyMovement[] = [];
  let running = openingBalance;
  let cursor = start;
  let guard = 0;
  while (cursor <= end && guard < 200) {
    const record = byDate.get(cursor);
    if (record) running = record.balance;
    rows.push({
      date: cursor,
      label: shortDate(cursor),
      stockIn: record?.in ?? 0,
      stockOut: record?.out ?? 0,
      balance: running,
    });
    cursor = addDaysISO(cursor, 1);
    guard += 1;
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Presentation helpers
// ---------------------------------------------------------------------------

export function entrySource(entry: LedgerEntry) {
  if (entry.source) return entry.source;
  switch (entry.type) {
    case "Stock In":
      return "Goods Receipt";
    case "Stock Out":
      return "Issue Stock";
    case "Transfer In":
      return "Stock Transfer IN";
    case "Transfer Out":
      return "Stock Transfer OUT";
    case "Adjustment":
      return entry.qtyIn > 0 ? "Positive Stock Adjustment" : "Negative Stock Adjustment";
    case "Opening Balance":
      return "Opening Balance";
    case "Reversal":
      return "Purchase Return Reversal";
    default:
      return entry.type;
  }
}

export function entryReference(entry: LedgerEntry) {
  return entry.reference ?? "—";
}

export function entryQuantity(entry: LedgerEntry) {
  return entry.qtyIn > 0 ? entry.qtyIn : entry.qtyOut;
}

export function entryTimestamp(entry: LedgerEntry) {
  return entry.time ? `${entry.date} ${entry.time}` : entry.date;
}

export function formatQuantity(value: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(value);
}

export function formatINR(value: number, decimals = 2) {
  return `₹${new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)}`;
}
