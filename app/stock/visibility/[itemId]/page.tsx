"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  FileText,
  Printer,
  Search,
} from "lucide-react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { getStockLevel } from "@/lib/utils";
import { RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  addDaysISO,
  buildDailySeries,
  entryQuantity,
  entryReference,
  entrySource,
  entryTimestamp,
  formatDateLong,
  formatINR,
  formatQuantity,
  locationBreakdown,
  summarizeMovement,
  withRunningBalance,
  type LedgerRow,
} from "@/lib/stock-overview";
import type { StockOutlet } from "@/types";

// ---------------------------------------------------------------------------
// Printable documents
// ---------------------------------------------------------------------------

const PRINT_STYLES = `
  * { box-sizing: border-box; }
  body { font-family: Inter, "Segoe UI", Arial, sans-serif; color: #0f172a; margin: 0; padding: 28px; }
  h1 { font-size: 20px; margin: 0 0 2px; color: #1e3a8a; }
  h2 { font-size: 16px; margin: 20px 0 8px; }
  .brand { border-bottom: 2px solid #2563eb; padding-bottom: 10px; margin-bottom: 16px; }
  .brand p { margin: 0; color: #475569; font-size: 12px; }
  .meta { color: #64748b; font-size: 11px; margin: 0 0 12px; }
  .cards { display: flex; gap: 10px; flex-wrap: wrap; margin: 12px 0 18px; }
  .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 12px; min-width: 120px; }
  .card span { display: block; font-size: 10px; color: #64748b; text-transform: uppercase; letter-spacing: .04em; }
  .card strong { font-size: 15px; }
  table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
  th { background: #f1f5f9; text-align: left; padding: 6px; border-bottom: 1px solid #cbd5e1; font-size: 9.5px; text-transform: uppercase; color: #475569; }
  td { padding: 6px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  .in { color: #047857; font-weight: 600; }
  .out { color: #b91c1c; font-weight: 600; }
  .kv td:first-child { width: 190px; color: #475569; font-weight: 600; }
  .footer { margin-top: 18px; color: #94a3b8; font-size: 10px; }
  @page { size: A4 landscape; margin: 14mm; }
`;

function escapeHtml(value: unknown) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function openPrintable(title: string, body: string) {
  const win = window.open("", "_blank", "width=1040,height=780");
  if (!win) {
    window.alert("Please allow pop-ups for this site to print or export PDF.");
    return;
  }
  win.document.write(
    `<!doctype html><html><head><meta charset="utf-8" /><title>${escapeHtml(title)}</title>` +
      `<style>${PRINT_STYLES}</style></head><body>${body}` +
      `<script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script>` +
      `</body></html>`
  );
  win.document.close();
  win.focus();
}

function printableTable(headers: string[], rows: (string | number)[][]) {
  return `<table><thead><tr>${headers
    .map((h) => `<th>${escapeHtml(h)}</th>`)
    .join("")}</tr></thead><tbody>${rows
    .map(
      (row) =>
        `<tr>${row
          .map((cell) => `<td>${escapeHtml(cell)}</td>`)
          .join("")}</tr>`
    )
    .join("")}</tbody></table>`;
}

function downloadCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// Small presentational helpers
// ---------------------------------------------------------------------------

function InfoItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-slate-900">{children}</dd>
    </div>
  );
}

function TransactionTable({
  rows,
  direction,
  onView,
}: {
  rows: LedgerRow[];
  direction: "in" | "out";
  onView: (row: LedgerRow) => void;
}) {
  const isIn = direction === "in";
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
          <tr>
            <th className="px-4 py-2 text-left">Date</th>
            <th className="px-4 py-2 text-left">Transaction ID</th>
            <th className="px-4 py-2 text-left">Source</th>
            <th className="px-4 py-2 text-left">Store / Outlet</th>
            <th className="px-4 py-2 text-right">Quantity {isIn ? "IN" : "OUT"}</th>
            <th className="px-4 py-2 text-right">Unit Cost</th>
            <th className="px-4 py-2 text-right">Total Value</th>
            <th className="px-4 py-2 text-right">Action</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const qty = isIn ? row.qtyIn : row.qtyOut;
            return (
              <tr key={row.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="whitespace-nowrap px-4 py-2">
                  <div>{row.date}</div>
                  <div className="text-[11px] text-slate-400">{row.time ?? "—"}</div>
                </td>
                <td className="px-4 py-2">
                  <button
                    type="button"
                    onClick={() => onView(row)}
                    className="font-mono text-xs text-blue-600 hover:underline"
                  >
                    {row.docNumber}
                  </button>
                </td>
                <td className="px-4 py-2 text-slate-600">{entrySource(row)}</td>
                <td className="px-4 py-2 text-slate-600">{row.location ?? "Main Store"}</td>
                <td className={`px-4 py-2 text-right font-semibold ${isIn ? "text-emerald-600" : "text-red-600"}`}>
                  {isIn ? "+" : "−"}
                  {formatQuantity(qty)}
                </td>
                <td className="px-4 py-2 text-right text-slate-600">{formatINR(row.unitPrice)}</td>
                <td className="px-4 py-2 text-right font-medium">{formatINR(qty * row.unitPrice)}</td>
                <td className="px-4 py-2 text-right">
                  <Button variant="ghost" size="sm" onClick={() => onView(row)}>
                    View
                  </Button>
                </td>
              </tr>
            );
          })}
          {rows.length === 0 && (
            <tr>
              <td colSpan={8} className="px-4 py-8 text-center text-sm text-slate-500">
                No stock {isIn ? "in" : "out"} transactions recorded for this product.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

export default function ProductStockOverviewPage() {
  return (
    <RoleAccessGate screen="S1" title="Product Stock Overview">
      <StockOverview />
    </RoleAccessGate>
  );
}

function StockOverview() {
  const router = useRouter();
  const params = useParams<{ itemId?: string | string[] }>();
  const rawId = params?.itemId;
  const itemId = Array.isArray(rawId) ? rawId[0] : rawId ?? "";

  const itemsById = useCatalogueStore((s) => s.itemsById);
  const categories = useCatalogueStore((s) => s.categories);
  const stockItems = useStockStore((s) => s.stockItems);
  const ledger = useStockStore((s) => s.ledger);

  const item = itemsById[itemId];
  const stockItem = stockItems.find((s) => s.itemId === itemId);
  const category = categories.find((c) => c.id === item?.categoryId);

  const rawLedger = useMemo(
    () => ledger.filter((entry) => entry.itemId === itemId),
    [ledger, itemId]
  );
  const movement = useMemo(() => withRunningBalance(rawLedger), [rawLedger]);
  const summary = useMemo(() => summarizeMovement(rawLedger), [rawLedger]);
  const locations = useMemo(() => locationBreakdown(rawLedger), [rawLedger]);

  const stockInRows = useMemo(
    () => movement.filter((entry) => entry.qtyIn > 0 && entry.type !== "Opening Balance"),
    [movement]
  );
  const stockOutRows = useMemo(
    () => movement.filter((entry) => entry.qtyOut > 0 && entry.type !== "Opening Balance"),
    [movement]
  );

  const [selected, setSelected] = useState<LedgerRow | null>(null);

  // Ledger filters
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");
  const [storeFilter, setStoreFilter] = useState("All");
  const [outletFilter, setOutletFilter] = useState("All");
  const [txnQuery, setTxnQuery] = useState("");
  const [refQuery, setRefQuery] = useState("");

  const filtered = useMemo(() => {
    const txn = txnQuery.trim().toLowerCase();
    const ref = refQuery.trim().toLowerCase();
    return movement.filter((entry) => {
      if (dateFrom && entry.date < dateFrom) return false;
      if (dateTo && entry.date > dateTo) return false;
      if (typeFilter !== "All" && entry.type !== typeFilter) return false;
      if (storeFilter !== "All" && (entry.location ?? "Main Store") !== storeFilter) return false;
      if (outletFilter !== "All" && entry.location !== outletFilter) return false;
      if (txn && !entry.docNumber.toLowerCase().includes(txn)) return false;
      if (ref && !(entry.reference ?? "").toLowerCase().includes(ref)) return false;
      return true;
    });
  }, [movement, dateFrom, dateTo, typeFilter, storeFilter, outletFilter, txnQuery, refQuery]);

  const hasFilters =
    Boolean(dateFrom || dateTo || txnQuery || refQuery) ||
    typeFilter !== "All" ||
    storeFilter !== "All" ||
    outletFilter !== "All";

  const resetFilters = () => {
    setDateFrom("");
    setDateTo("");
    setTypeFilter("All");
    setStoreFilter("All");
    setOutletFilter("All");
    setTxnQuery("");
    setRefQuery("");
  };

  // Chart range
  const [range, setRange] = useState<"7" | "30" | "90" | "custom">("30");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const lastMovementDate = summary.lastDate ?? new Date().toISOString().slice(0, 10);
  const presetStart = (days: number) => addDaysISO(lastMovementDate, -(days - 1));
  const chartStart =
    range === "custom" ? customFrom || presetStart(30) : presetStart(Number(range));
  const chartEnd = range === "custom" ? customTo || lastMovementDate : lastMovementDate;
  const series = useMemo(
    () => buildDailySeries(rawLedger, chartStart, chartEnd),
    [rawLedger, chartStart, chartEnd]
  );

  const chooseRange = (next: "7" | "30" | "90" | "custom") => {
    if (next === "custom" && (!customFrom || !customTo)) {
      setCustomFrom(presetStart(30));
      setCustomTo(lastMovementDate);
    }
    setRange(next);
  };

  const focusLocation = (location: StockOutlet) => {
    if (location === "Main Store") {
      setStoreFilter("Main Store");
      setOutletFilter("All");
    } else {
      setStoreFilter("All");
      setOutletFilter(location);
    }
    document.getElementById("stock-ledger")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  if (!item || !stockItem) {
    return (
      <Card className="mx-auto max-w-xl">
        <CardContent className="space-y-3 p-8 text-center">
          <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" />
          <h2 className="font-heading text-lg font-semibold">Product not found</h2>
          <p className="text-sm text-slate-500">
            This product is not part of the current stock register.
          </p>
          <Button variant="outline" onClick={() => router.push("/stock/visibility")}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to Stock Visibility
          </Button>
        </CardContent>
      </Card>
    );
  }

  const outletTotal =
    (stockItem.outletStock["Outlet A"] ?? 0) + (stockItem.outletStock["Outlet B"] ?? 0);
  const currentStock = stockItem.storeStock + outletTotal;
  const stockValue = currentStock * stockItem.avgCost;
  const ledgerBalance = movement.length ? movement[movement.length - 1].balance : 0;
  const reconciled = Math.abs(ledgerBalance - currentStock) < 0.001;

  const status =
    currentStock < 0 ? "Negative" : getStockLevel(currentStock, stockItem.reorderLevel);
  const statusVariant =
    status === "In Stock"
      ? "success"
      : status === "Low"
      ? "warning"
      : ("destructive" as const);

  const adjustmentLabel =
    summary.adjustments === 0
      ? "0"
      : `${summary.adjustments > 0 ? "+" : "−"}${formatQuantity(Math.abs(summary.adjustments))}`;

  const cards = [
    {
      label: "Opening Stock",
      value: formatQuantity(summary.opening),
      note: summary.firstDate ? `As at ${formatDateLong(summary.firstDate)}` : "No opening balance",
      tone: "text-slate-900",
    },
    {
      label: "Total Stock IN",
      value: `+${formatQuantity(summary.stockIn)}`,
      note: "Purchases, direct stock-in, reversals",
      tone: "text-emerald-600",
    },
    {
      label: "Total Stock OUT",
      value: `−${formatQuantity(summary.stockOut)}`,
      note: "Issues, consumption, department issues",
      tone: "text-red-600",
    },
    {
      label: "Current Available Stock",
      value: formatQuantity(currentStock),
      note: `${formatQuantity(stockItem.storeStock)} store · ${formatQuantity(outletTotal)} outlets`,
      tone: "text-slate-900",
    },
    {
      label: "Stock Adjustments",
      value: adjustmentLabel,
      note: "Physical counts, damage, loss",
      tone: "text-slate-900",
    },
    {
      label: "Closing Stock Value",
      value: formatINR(stockValue, 0),
      note: `At ${formatINR(stockItem.avgCost)} / ${item.baseUnit}`,
      tone: "text-slate-900",
    },
  ];

  // ------------------------------------------------------------------
  // Exports & print
  // ------------------------------------------------------------------

  const ledgerCsvRows = (): (string | number)[][] => [
    [
      "Date & Time",
      "Transaction ID",
      "Transaction Type",
      "Source",
      "Reference",
      "Location",
      "Stock IN",
      "Stock OUT",
      "Balance",
      "Unit Cost",
      "Total Value",
      "User",
    ],
    ...filtered.map((entry) => [
      entryTimestamp(entry),
      entry.docNumber,
      entry.type,
      entrySource(entry),
      entryReference(entry),
      entry.location ?? "Main Store",
      entry.qtyIn || 0,
      entry.qtyOut || 0,
      entry.balance,
      entry.unitPrice.toFixed(2),
      (entryQuantity(entry) * entry.unitPrice).toFixed(2),
      entry.user ?? "",
    ]),
  ];

  const exportExcel = () => {
    downloadCsv(`stock-ledger-${item.sku}.csv`, ledgerCsvRows());
  };

  const summaryHtml = `<div class="cards">
    <div class="card"><span>Opening Stock</span><strong>${escapeHtml(formatQuantity(summary.opening))}</strong></div>
    <div class="card"><span>Total Stock IN</span><strong>+${escapeHtml(formatQuantity(summary.stockIn))}</strong></div>
    <div class="card"><span>Total Stock OUT</span><strong>−${escapeHtml(formatQuantity(summary.stockOut))}</strong></div>
    <div class="card"><span>Current Stock</span><strong>${escapeHtml(formatQuantity(currentStock))}</strong></div>
    <div class="card"><span>Adjustments</span><strong>${escapeHtml(adjustmentLabel)}</strong></div>
    <div class="card"><span>Closing Value</span><strong>${escapeHtml(formatINR(stockValue, 0))}</strong></div>
  </div>`;

  const printLedger = () => {
    const rows = filtered.map((entry) => [
      entryTimestamp(entry),
      entry.docNumber,
      entry.type,
      entrySource(entry),
      entryReference(entry),
      entry.location ?? "Main Store",
      entry.qtyIn ? `+${formatQuantity(entry.qtyIn)}` : "",
      entry.qtyOut ? `−${formatQuantity(entry.qtyOut)}` : "",
      formatQuantity(entry.balance),
      entry.user ?? "",
    ]);
    openPrintable(
      `Stock Ledger — ${item.name}`,
      `<div class="brand"><h1>HotelPro · Stock Ledger</h1>
        <p>${escapeHtml(item.name)} (${escapeHtml(item.sku)}) · ${escapeHtml(
        category?.name ?? "Uncategorised"
      )} · Unit: ${escapeHtml(item.baseUnit)} · Historical demonstration data to 04 Oct 2026</p></div>
      ${summaryHtml}
      ${printableTable(
        ["Date & Time", "Txn ID", "Type", "Source", "Reference", "Location", "Stock IN", "Stock OUT", "Balance", "User"],
        rows
      )}
      <p class="footer">Generated ${escapeHtml(new Date().toLocaleString("en-IN"))} · ${
        filtered.length
      } of ${movement.length} movements · Closing Stock = Opening + IN − OUT + Adjustments</p>`
    );
  };

  const printTransaction = (entry: LedgerRow) => {
    const quantity = entry.qtyIn > 0 ? `+${formatQuantity(entry.qtyIn)} IN` : `−${formatQuantity(entry.qtyOut)} OUT`;
    const sourceStore =
      entry.type === "Transfer In" ? `Main Store → ${entry.location ?? "Outlet"}` : entry.location ?? "Main Store";
    const rows: [string, string][] = [
      ["Transaction ID", entry.docNumber],
      ["Transaction Date", entryTimestamp(entry)],
      ["Transaction Type", entry.type],
      ["Product Name", item.name],
      ["Product SKU", item.sku],
      ["Quantity", `${quantity} ${item.baseUnit}`],
      ["Unit Cost", formatINR(entry.unitPrice)],
      ["Total Amount", formatINR(entryQuantity(entry) * entry.unitPrice)],
      ["Source Store", sourceStore],
      ["Destination Outlet", entry.destination ?? "—"],
      ["Reference Document", entryReference(entry)],
      ["Created By", entry.user ?? "—"],
      ["Approved By", entry.approvedBy ?? "—"],
      ["Remarks", entry.remarks ?? entry.description],
    ];
    openPrintable(
      `Transaction ${entry.docNumber}`,
      `<div class="brand"><h1>HotelPro · Stock Transaction</h1>
        <p>${escapeHtml(item.name)} (${escapeHtml(item.sku)}) · ${escapeHtml(entry.type)}</p></div>
      <table class="kv"><tbody>${rows
        .map(
          ([label, value]) =>
            `<tr><td>${escapeHtml(label)}</td><td>${escapeHtml(value)}</td></tr>`
        )
        .join("")}</tbody></table>
      <p class="footer">Generated ${escapeHtml(new Date().toLocaleString("en-IN"))} · System generated document</p>`
    );
  };

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => router.push("/stock/visibility")}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Stock Visibility
      </button>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-700">
            S1 · Stock Overview
          </p>
          <h2 className="font-heading text-2xl font-semibold text-slate-900">{item.name}</h2>
          <p className="text-sm text-slate-500">
            {item.sku} · {category?.name ?? "Uncategorised"} · Unit of measurement: {item.baseUnit}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Historical demonstration data · physical count cut-off 05 Oct 2026
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant={statusVariant}>{status}</Badge>
          <div className="text-right">
            <p className="text-[11px] uppercase tracking-wide text-slate-500">Current stock</p>
            <p className="font-heading text-xl font-semibold text-slate-900">
              {formatQuantity(currentStock)} <span className="text-sm font-medium text-slate-500">{item.baseUnit}</span>
            </p>
          </div>
        </div>
      </div>

      <Card>
        <CardContent className="p-5">
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            <InfoItem label="Product Code / SKU">{item.sku}</InfoItem>
            <InfoItem label="Category">{category?.name ?? "—"}</InfoItem>
            <InfoItem label="Unit of Measurement">{item.baseUnit}</InfoItem>
            <InfoItem label="Average Purchase Cost">{formatINR(stockItem.avgCost)}</InfoItem>
            <InfoItem label="Current Stock">{formatQuantity(currentStock)}</InfoItem>
            <InfoItem label="Total Stock Value">{formatINR(stockValue, 0)}</InfoItem>
            <InfoItem label="Stock Status">
              <Badge variant={statusVariant}>{status}</Badge>
            </InfoItem>
          </dl>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {cards.map((card) => (
          <Card key={card.label}>
            <CardContent className="p-4">
              <p className="text-xs text-slate-500">{card.label}</p>
              <p className={`mt-1 text-2xl font-semibold ${card.tone}`}>{card.value}</p>
              <p className="mt-1 text-[11px] leading-snug text-slate-400">{card.note}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div
        className={`flex flex-wrap items-center gap-2 rounded-lg border px-4 py-2.5 text-xs ${
          reconciled
            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
            : "border-amber-200 bg-amber-50 text-amber-800"
        }`}
      >
        {reconciled ? (
          <span>
            Ledger reconciled — the closing balance of {formatQuantity(currentStock)} {item.baseUnit} matches
            Stock Visibility.
          </span>
        ) : (
          <>
            <AlertTriangle className="h-4 w-4" />
            <span>
              Ledger balance {formatQuantity(ledgerBalance)} differs from Stock Visibility{" "}
              {formatQuantity(currentStock)}. Review the movements below.
            </span>
          </>
        )}
        <span className="text-slate-500 sm:ml-auto">
          Closing = Opening + IN − OUT + Adjustments · transfers of{" "}
          {formatQuantity(summary.transferIn)} {item.baseUnit} moved between locations
        </span>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <div>
            <h3 className="font-semibold text-slate-900">Stock IN</h3>
            <p className="text-xs text-slate-500">
              Every movement that increased this product&apos;s stock.
            </p>
          </div>
          <Badge variant="success">{stockInRows.length} transactions</Badge>
        </div>
        <TransactionTable rows={stockInRows.slice().reverse()} direction="in" onView={setSelected} />
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <div>
            <h3 className="font-semibold text-slate-900">Stock OUT</h3>
            <p className="text-xs text-slate-500">
              Every movement that reduced this product&apos;s stock.
            </p>
          </div>
          <Badge variant="destructive">{stockOutRows.length} transactions</Badge>
        </div>
        <TransactionTable rows={stockOutRows.slice().reverse()} direction="out" onView={setSelected} />
      </Card>

      <div id="stock-ledger" className="scroll-mt-6">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-3">
            <div>
              <h3 className="font-semibold text-slate-900">Stock Movement Ledger</h3>
              <p className="text-xs text-slate-500">
                Chronological balance after every transaction. Green = stock in, red = stock out.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={exportExcel}>
                <Download className="mr-1.5 h-3.5 w-3.5" /> Export to Excel
              </Button>
              <Button variant="outline" size="sm" onClick={printLedger}>
                <FileText className="mr-1.5 h-3.5 w-3.5" /> Export to PDF
              </Button>
              <Button variant="outline" size="sm" onClick={printLedger}>
                <Printer className="mr-1.5 h-3.5 w-3.5" /> Print Stock Ledger
              </Button>
            </div>
          </div>

          <div className="space-y-3 border-b border-slate-100 bg-slate-50/60 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-slate-500">
                From
                <Input
                  type="date"
                  value={dateFrom}
                  max={dateTo || undefined}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="h-9 w-[150px] bg-white text-xs"
                />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-slate-500">
                To
                <Input
                  type="date"
                  value={dateTo}
                  min={dateFrom || undefined}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="h-9 w-[150px] bg-white text-xs"
                />
              </label>
              <select
                aria-label="Transaction type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="h-9 rounded-md border border-slate-200 bg-white px-2 text-xs"
              >
                {[
                  "All",
                  "Stock In",
                  "Stock Out",
                  "Adjustment",
                  "Transfer In",
                  "Transfer Out",
                  "Opening Balance",
                  "Reversal",
                ].map((type) => (
                  <option key={type} value={type}>
                    {type === "All" ? "All transaction types" : type}
                  </option>
                ))}
              </select>
              <select
                aria-label="Store"
                value={storeFilter}
                onChange={(e) => {
                  setStoreFilter(e.target.value);
                  if (e.target.value !== "All") setOutletFilter("All");
                }}
                className="h-9 rounded-md border border-slate-200 bg-white px-2 text-xs"
              >
                <option value="All">All stores</option>
                <option value="Main Store">Main Store</option>
              </select>
              <select
                aria-label="Outlet"
                value={outletFilter}
                onChange={(e) => {
                  setOutletFilter(e.target.value);
                  if (e.target.value !== "All") setStoreFilter("All");
                }}
                className="h-9 rounded-md border border-slate-200 bg-white px-2 text-xs"
              >
                <option value="All">All outlets</option>
                <option value="Outlet A">Outlet A</option>
                <option value="Outlet B">Outlet B</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[190px] flex-1">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <Input
                  value={txnQuery}
                  onChange={(e) => setTxnQuery(e.target.value)}
                  placeholder="Search transaction ID"
                  className="h-9 bg-white pl-8 text-xs"
                />
              </div>
              <div className="relative min-w-[190px] flex-1">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <Input
                  value={refQuery}
                  onChange={(e) => setRefQuery(e.target.value)}
                  placeholder="Search reference number"
                  className="h-9 bg-white pl-8 text-xs"
                />
              </div>
              <Button variant="ghost" size="sm" onClick={resetFilters} disabled={!hasFilters}>
                Clear filters
              </Button>
              <span className="ml-auto text-xs text-slate-500">
                {filtered.length} of {movement.length} movements
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2 text-left">Date &amp; Time</th>
                  <th className="px-4 py-2 text-left">Transaction ID</th>
                  <th className="px-4 py-2 text-left">Transaction Type</th>
                  <th className="px-4 py-2 text-left">Reference</th>
                  <th className="px-4 py-2 text-right">Stock IN</th>
                  <th className="px-4 py-2 text-right">Stock OUT</th>
                  <th className="px-4 py-2 text-right">Balance</th>
                  <th className="px-4 py-2 text-left">User</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((entry) => (
                  <tr key={entry.id} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-2">
                      <div>{entry.date}</div>
                      <div className="text-[11px] text-slate-400">{entry.time ?? "—"}</div>
                    </td>
                    <td className="px-4 py-2">
                      <button
                        type="button"
                        onClick={() => setSelected(entry)}
                        className="font-mono text-xs text-blue-600 hover:underline"
                      >
                        {entry.docNumber}
                      </button>
                    </td>
                    <td className="px-4 py-2">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            entry.qtyIn > 0 ? "bg-emerald-500" : entry.qtyOut > 0 ? "bg-red-500" : "bg-slate-400"
                          }`}
                        />
                        {entry.type}
                      </span>
                      <span className="block text-[11px] text-slate-400">
                        {entry.location ?? "Main Store"}
                      </span>
                    </td>
                    <td className="px-4 py-2">
                      <span className="text-xs text-blue-600" title={entry.reference}>
                        {entryReference(entry)}
                      </span>
                      <span className="block max-w-[220px] truncate text-[11px] text-slate-400">
                        {entrySource(entry)}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-right font-semibold text-emerald-600">
                      {entry.qtyIn ? `+${formatQuantity(entry.qtyIn)}` : "—"}
                    </td>
                    <td className="px-4 py-2 text-right font-semibold text-red-600">
                      {entry.qtyOut ? `−${formatQuantity(entry.qtyOut)}` : "—"}
                    </td>
                    <td
                      className={`px-4 py-2 text-right font-semibold ${
                        entry.balance < 0 ? "text-red-600" : "text-slate-900"
                      }`}
                    >
                      {formatQuantity(entry.balance)}
                    </td>
                    <td className="px-4 py-2 text-slate-600">{entry.user ?? "—"}</td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-sm text-slate-500">
                      No movements match these filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card>
        <div className="border-b border-slate-100 px-4 py-3">
          <h3 className="font-semibold text-slate-900">Store &amp; Outlet-wise Stock</h3>
          <p className="text-xs text-slate-500">
            Where this product is available. Click a location to filter the ledger above.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2 text-left">Location</th>
                <th className="px-4 py-2 text-right">Opening Stock</th>
                <th className="px-4 py-2 text-right">Stock IN</th>
                <th className="px-4 py-2 text-right">Stock OUT</th>
                <th className="px-4 py-2 text-right">Current Stock</th>
                <th className="px-4 py-2 text-right">Stock Value</th>
              </tr>
            </thead>
            <tbody>
              {locations.map((row) => (
                <tr
                  key={row.location}
                  onClick={() => focusLocation(row.location)}
                  className="cursor-pointer border-t border-slate-100 hover:bg-blue-50/60"
                  title={`Show ${row.location} transactions in the ledger`}
                >
                  <td className="px-4 py-2 font-medium text-blue-700">{row.location}</td>
                  <td className="px-4 py-2 text-right">{formatQuantity(row.opening)}</td>
                  <td className="px-4 py-2 text-right text-emerald-600">
                    {row.stockIn ? `+${formatQuantity(row.stockIn)}` : "—"}
                  </td>
                  <td className="px-4 py-2 text-right text-red-600">
                    {row.stockOut ? `−${formatQuantity(row.stockOut)}` : "—"}
                  </td>
                  <td className="px-4 py-2 text-right font-semibold">{formatQuantity(row.current)}</td>
                  <td className="px-4 py-2 text-right">{formatINR(row.current * stockItem.avgCost, 0)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50/70">
                <td className="px-4 py-2 font-semibold">Total</td>
                <td className="px-4 py-2 text-right font-semibold">{formatQuantity(summary.opening)}</td>
                <td className="px-4 py-2 text-right font-semibold text-emerald-700">
                  {formatQuantity(locations.reduce((sum, row) => sum + row.stockIn, 0))}
                </td>
                <td className="px-4 py-2 text-right font-semibold text-red-700">
                  {formatQuantity(locations.reduce((sum, row) => sum + row.stockOut, 0))}
                </td>
                <td className="px-4 py-2 text-right font-semibold">{formatQuantity(currentStock)}</td>
                <td className="px-4 py-2 text-right font-semibold">{formatINR(stockValue, 0)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <div>
            <h3 className="font-semibold text-slate-900">Stock Movement Visualization</h3>
            <p className="text-xs text-slate-500">
              Daily flow and the available balance carried forward to{" "}
              {chartEnd ? new Date(`${chartEnd}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—"}.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["7", "Last 7 Days"],
                ["30", "Last 30 Days"],
                ["90", "Last 3 Months"],
                ["custom", "Custom"],
              ] as const
            ).map(([value, label]) => (
              <Button
                key={value}
                size="sm"
                variant={range === value ? "default" : "outline"}
                onClick={() => chooseRange(value)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
        {range === "custom" && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2">
            <label className="flex items-center gap-1.5 text-xs text-slate-500">
              From
              <Input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-9 w-[150px] text-xs"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-slate-500">
              To
              <Input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-9 w-[150px] text-xs"
              />
            </label>
            <span className="text-xs text-slate-400">
              {chartStart > chartEnd ? "Start date must be before end date." : `${series.length} days shown`}
            </span>
          </div>
        )}
        <CardContent className="p-4">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={series} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11 }}
                  minTickGap={28}
                  interval="preserveStartEnd"
                />
                <YAxis yAxisId="qty" tick={{ fontSize: 11 }} width={44} />
                <YAxis yAxisId="balance" orientation="right" tick={{ fontSize: 11 }} width={48} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  yAxisId="qty"
                  dataKey="stockIn"
                  name="Stock IN"
                  fill="#10b981"
                  barSize={series.length > 20 ? 5 : 16}
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  yAxisId="qty"
                  dataKey="stockOut"
                  name="Stock OUT"
                  fill="#ef4444"
                  barSize={series.length > 20 ? 5 : 16}
                  radius={[3, 3, 0, 0]}
                />
                <Line
                  yAxisId="balance"
                  type="monotone"
                  dataKey="balance"
                  name="Available Balance"
                  stroke="#2563eb"
                  strokeWidth={2}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          {series.length === 0 && (
            <p className="pb-2 text-center text-xs text-slate-500">
              No movements in the selected date range.
            </p>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Transaction {selected?.docNumber}</DialogTitle>
            <DialogDescription>
              {selected?.type} · {selected ? entryTimestamp(selected) : ""}
            </DialogDescription>
          </DialogHeader>
          {selected && (
            <div className="space-y-4">
              <dl className="grid gap-3 sm:grid-cols-2">
                <InfoItem label="Transaction ID">{selected.docNumber}</InfoItem>
                <InfoItem label="Transaction Date">{entryTimestamp(selected)}</InfoItem>
                <InfoItem label="Transaction Type">{selected.type}</InfoItem>
                <InfoItem label="Source">{entrySource(selected)}</InfoItem>
                <InfoItem label="Product Name">{item.name}</InfoItem>
                <InfoItem label="Product SKU">{item.sku}</InfoItem>
                <InfoItem label="Quantity">
                  <span className={selected.qtyIn > 0 ? "text-emerald-600" : "text-red-600"}>
                    {selected.qtyIn > 0 ? "+" : "−"}
                    {formatQuantity(entryQuantity(selected))} {item.baseUnit}
                  </span>
                </InfoItem>
                <InfoItem label="Unit Cost">{formatINR(selected.unitPrice)}</InfoItem>
                <InfoItem label="Total Amount">
                  {formatINR(entryQuantity(selected) * selected.unitPrice)}
                </InfoItem>
                <InfoItem label="Source Store">
                  {selected.type === "Transfer In"
                    ? `Main Store → ${selected.location ?? "Outlet"}`
                    : selected.location ?? "Main Store"}
                </InfoItem>
                <InfoItem label="Destination Outlet">{selected.destination ?? "—"}</InfoItem>
                <InfoItem label="Reference Document">{entryReference(selected)}</InfoItem>
                <InfoItem label="Created By">{selected.user ?? "—"}</InfoItem>
                <InfoItem label="Approved By">{selected.approvedBy ?? "—"}</InfoItem>
                <InfoItem label="Balance After">{formatQuantity(selected.balance)}</InfoItem>
              </dl>
              <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                <p className="text-[11px] uppercase tracking-wide text-slate-500">Remarks</p>
                <p className="mt-1">{selected.remarks ?? selected.description}</p>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelected(null)}>
              Close
            </Button>
            <Button onClick={() => selected && printTransaction(selected)}>
              <Printer className="mr-2 h-4 w-4" /> Print Transaction
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
