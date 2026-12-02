"use client";

import { useMemo, useState } from "react";
import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Search,
  CheckCircle2,
  Eye,
} from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { analyzeItemPriceWatch, formatINR, round2 } from "@/lib/procurement-utils";
import { cn } from "@/lib/utils";
import { RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function PriceWatchPage() {
  const { vendors, vendorPrices, stockIns } = useProcurementStore();
  const { itemsById } = useCatalogueStore();

  const [search, setSearch] = useState("");
  const [onlyOutliers, setOnlyOutliers] = useState(false);
  const [detailItemId, setDetailItemId] = useState<string | null>(null);

  // Collect all items that have vendor mappings or stock-in history
  const trackedItemIds = useMemo(() => {
    const ids = new Set<string>();
    vendorPrices.forEach((vp) => ids.add(vp.itemId));
    stockIns.forEach((si) => {
      if (si.entryType === "po_receipt" || si.entryType === "direct_stock_in") {
        ids.add(si.itemId);
      }
    });
    return Array.from(ids);
  }, [vendorPrices, stockIns]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trackedItemIds
      .map((itemId) => {
        const item = itemsById[itemId];
        if (!item) return null;
        const mappings = vendorPrices
          .filter((vp) => vp.itemId === itemId)
          .sort((a, b) => a.baseUnitPrice - b.baseUnitPrice);
        const analysis = analyzeItemPriceWatch(itemId, stockIns, 8);
        const lowest = mappings[0];
        const highest = mappings[mappings.length - 1];
        const lowestVendor = lowest ? vendors.find((v) => v.id === lowest.vendorId) : undefined;
        return {
          item,
          mappings,
          analysis,
          lowest,
          highest,
          lowestVendor,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .filter((r) => {
        if (onlyOutliers && !r.analysis?.isOutlier) return false;
        if (q) {
          return (
            r.item.name.toLowerCase().includes(q) ||
            r.item.sku.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        const aOut = a.analysis?.isOutlier ? 1 : 0;
        const bOut = b.analysis?.isOutlier ? 1 : 0;
        if (aOut !== bOut) return bOut - aOut;
        return Math.abs(b.analysis?.deviationPct ?? 0) - Math.abs(a.analysis?.deviationPct ?? 0);
      });
  }, [trackedItemIds, itemsById, vendorPrices, stockIns, vendors, search, onlyOutliers]);

  const outlierCount = rows.filter((r) => r.analysis?.isOutlier).length;
  const detailRow = detailItemId ? rows.find((r) => r.item.id === detailItemId) : null;

  return (
    <RoleAccessGate
      screen="P11"
      title="Price Watch"
      allowedRolesLabel="Purchase Manager, Owner, Admin"
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-2xl font-semibold text-slate-900">
              Price Watch & Vendor Comparison
            </h2>
            <p className="text-sm text-slate-500">
              Normalized base-unit pricing across vendors. Outliers flagged against the last 5 stock-in average (±8%).
            </p>
          </div>
          <Button
            variant={onlyOutliers ? "default" : "outline"}
            className="gap-2"
            onClick={() => setOnlyOutliers((v) => !v)}
          >
            <AlertTriangle className="h-4 w-4" />
            Outliers Only ({outlierCount})
          </Button>
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="relative max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Search tracked products or SKU..."
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Normalized Base-Unit Price Matrix ({rows.length} products)
            </CardTitle>
            <CardDescription>
              All vendor quotes and stock-in records are normalized per Catalogue base unit (kg, L, pcs).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                    <th className="pb-3 font-medium">Product</th>
                    <th className="pb-3 font-medium">Best Vendor Price</th>
                    <th className="pb-3 font-medium">Vendors</th>
                    <th className="pb-3 font-medium">5-Stock-In Avg</th>
                    <th className="pb-3 font-medium">Latest Stock-In</th>
                    <th className="pb-3 font-medium">Trend / Outlier</th>
                    <th className="pb-3 text-right font-medium">Compare</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ item, mappings, analysis, lowest, lowestVendor }) => (
                    <tr key={item.id} className="border-b border-slate-50 hover:bg-slate-50/70">
                      <td className="py-3">
                        <p className="font-medium text-slate-900">{item.name}</p>
                        <p className="text-xs text-slate-500">
                          {item.sku} · Base: {item.baseUnit}
                        </p>
                      </td>
                      <td className="py-3">
                        {lowest ? (
                          <div>
                            <p className="font-semibold text-emerald-700">
                              {formatINR(lowest.baseUnitPrice)} / {item.baseUnit}
                            </p>
                            <p className="text-xs text-slate-500">{lowestVendor?.name}</p>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">No vendor map</span>
                        )}
                      </td>
                      <td className="py-3">
                        <Badge variant="secondary">{mappings.length} vendors</Badge>
                      </td>
                      <td className="py-3 text-slate-700">
                        {analysis ? (
                          <span>
                            {formatINR(analysis.avgLast5)} / {item.baseUnit}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">No stock-ins</span>
                        )}
                      </td>
                      <td className="py-3 font-medium text-slate-900">
                        {analysis ? (
                          <span>
                            {formatINR(analysis.latestPrice)} / {item.baseUnit}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="py-3">
                        {analysis ? (
                          analysis.isOutlier ? (
                            <Badge
                              variant={analysis.direction === "up" ? "destructive" : "success"}
                              className="gap-1"
                            >
                              {analysis.direction === "up" ? (
                                <TrendingUp className="h-3 w-3" />
                              ) : (
                                <TrendingDown className="h-3 w-3" />
                              )}
                              {analysis.deviationPct >= 0 ? "+" : ""}
                              {analysis.deviationPct}% Outlier
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="gap-1 text-slate-600">
                              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                              Stable ({analysis.deviationPct >= 0 ? "+" : ""}
                              {analysis.deviationPct}%)
                            </Badge>
                          )
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-1.5"
                          onClick={() => setDetailItemId(item.id)}
                        >
                          <Eye className="h-3.5 w-3.5" /> Inspect
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Product Price Detail & Vendor Comparison Dialog */}
        <Dialog open={Boolean(detailRow)} onOpenChange={(o) => !o && setDetailItemId(null)}>
          <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
            {detailRow && (
              <>
                <DialogHeader>
                  <DialogTitle>
                    {detailRow.item.name} · Vendor Price & Trend Analysis
                  </DialogTitle>
                  <DialogDescription>
                    Normalized to base unit ({detailRow.item.baseUnit}). Outlier check uses the last 5 stock-in records.
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-5">
                  {/* Vendor Comparison */}
                  <div>
                    <h4 className="mb-2 text-sm font-semibold text-slate-800">
                      Vendor Price Comparison
                    </h4>
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-sm">
                        <thead className="bg-slate-50">
                          <tr className="text-left text-xs text-slate-500">
                            <th className="p-2.5 font-medium">Vendor</th>
                            <th className="p-2.5 font-medium">Pack Price</th>
                            <th className="p-2.5 font-medium">Normalized ({detailRow.item.baseUnit})</th>
                            <th className="p-2.5 font-medium">vs Best</th>
                            <th className="p-2.5 font-medium">Last Quoted</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detailRow.mappings.map((m, idx) => {
                            const v = vendors.find((ven) => ven.id === m.vendorId);
                            const best = detailRow.mappings[0].baseUnitPrice;
                            const diffPct =
                              best > 0 ? round2(((m.baseUnitPrice - best) / best) * 100) : 0;
                            return (
                              <tr key={m.id} className="border-t border-slate-100">
                                <td className="p-2.5 font-medium text-slate-900">
                                  {v?.name}
                                  {idx === 0 && (
                                    <Badge variant="success" className="ml-2 text-[10px]">
                                      Lowest
                                    </Badge>
                                  )}
                                </td>
                                <td className="p-2.5">{formatINR(m.unitPrice)}</td>
                                <td className="p-2.5 font-semibold">
                                  {formatINR(m.baseUnitPrice)} / {detailRow.item.baseUnit}
                                </td>
                                <td className="p-2.5 text-xs text-slate-600">
                                  {diffPct === 0 ? "Baseline" : `+${diffPct}%`}
                                </td>
                                <td className="p-2.5 text-xs text-slate-500">{m.lastQuotedAt}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Historical Trend Chart */}
                  {detailRow.analysis && detailRow.analysis.history.length > 0 && (
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <h4 className="text-sm font-semibold text-slate-800">
                          Stock-In Price Trend (₹ / {detailRow.item.baseUnit})
                        </h4>
                        <span className="text-xs text-slate-500">
                          5-Record Avg: <strong>{formatINR(detailRow.analysis.avgLast5)}</strong>
                        </span>
                      </div>
                      <div className="h-56 rounded-lg border border-slate-200 p-3">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={detailRow.analysis.history}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                            <YAxis tick={{ fontSize: 11 }} stroke="#94a3b8" />
                            <Tooltip
                              formatter={(val) => [
                                formatINR(Number(val)),
                                `Price / ${detailRow.item.baseUnit}`,
                              ]}
                            />
                            <Line
                              type="monotone"
                              dataKey="price"
                              stroke="#2563eb"
                              strokeWidth={2}
                              dot={{ r: 4 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </RoleAccessGate>
  );
}
