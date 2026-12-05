"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BarChart3, Search, Eye, AlertTriangle, Truck, PackageX, Scale } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useRecipeStore } from "@/store/useRecipeStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { formatINR, round2 } from "@/lib/procurement-utils";
import {
  batchSourceLabel,
  isDailySource,
  isEventSource,
  productionSourceLabel,
  sourceBadgeClass,
  sumDistributed,
} from "@/lib/production-utils";
import { batchStatusBadgeClass, computeBatchVariance } from "@/lib/recipe-utils";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function BatchHistoryVariancePage() {
  const { recipes, batches } = useRecipeStore();
  const itemsById = useCatalogueStore((s) => s.itemsById);

  const [search, setSearch] = useState("");
  const [recipeFilter, setRecipeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [outletFilter, setOutletFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");

  const outlets = useMemo(
    () => Array.from(new Set(batches.map((b) => b.outlet))).sort(),
    [batches]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return batches.filter((b) => {
      if (recipeFilter !== "all" && b.recipeId !== recipeFilter) return false;
      if (statusFilter !== "all" && b.status !== statusFilter) return false;
      if (outletFilter !== "all" && b.outlet !== outletFilter) return false;
      if (sourceFilter === "daily" && !isDailySource(b.sourceType)) return false;
      if (sourceFilter === "event" && !isEventSource(b.sourceType)) return false;
      if (q) {
        const r = recipes.find((x) => x.id === b.recipeId);
        return (
          b.batchNumber.toLowerCase().includes(q) ||
          (r?.name.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }, [batches, recipeFilter, statusFilter, outletFilter, sourceFilter, search, recipes]);

  const chartData = useMemo(
    () =>
      filtered.slice(0, 8).map((b) => ({
        batch: b.batchNumber.replace("BCH-2026-", "#"),
        standardCost: b.standardCost,
        actualCost: b.actualCost,
      })),
    [filtered]
  );

  const rejectedBatches = batches.filter((b) => b.status === "Rejected");

  const distributionRows = useMemo(
    () =>
      filtered
        .flatMap((b) =>
          (b.distributions ?? []).map((d) => ({ batch: b, distribution: d }))
        )
        .sort((a, b) =>
          b.distribution.distributedAt.localeCompare(a.distribution.distributedAt)
        ),
    [filtered]
  );

  const wastageRows = useMemo(
    () =>
      filtered
        .flatMap((b) =>
          b.wastages.map((w) => ({ batch: b, wastage: w }))
        )
        .sort((a, b) => b.wastage.recordedAt.localeCompare(a.wastage.recordedAt)),
    [filtered]
  );

  const usageVariances = useMemo(
    () =>
      filtered.flatMap((b) =>
        b.ingredientUsages
          .filter((u) => Math.abs(u.actualQty - u.standardQty) > 0.001)
          .map((u) => ({
            batch: b,
            usage: u,
            varianceQty: round2(u.actualQty - u.standardQty),
            varianceValue: round2((u.actualQty - u.standardQty) * u.actualUnitCost),
          }))
      ),
    [filtered]
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-heading text-2xl font-semibold text-slate-900">
          Batch History & Variance Analytics
        </h2>
        <p className="text-sm text-slate-500">
          Analyze Price, Quantity, Yield, and Labour variances across production batches.
        </p>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-3 p-4 md:grid-cols-5">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search batch # or recipe..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={recipeFilter} onValueChange={setRecipeFilter}>
            <SelectTrigger>
              <SelectValue placeholder="All Recipes" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Recipes</SelectItem>
              {recipes.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.code} · {r.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={outletFilter} onValueChange={setOutletFilter}>
            <SelectTrigger>
              <SelectValue placeholder="All Outlets" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Outlets</SelectItem>
              {outlets.map((o) => (
                <SelectItem key={o} value={o}>
                  {o}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sourceFilter} onValueChange={setSourceFilter}>
            <SelectTrigger>
              <SelectValue placeholder="All Sources" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Sources</SelectItem>
              <SelectItem value="daily">Daily Production</SelectItem>
              <SelectItem value="event">Event Production</SelectItem>
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger>
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="Completed">Completed</SelectItem>
              <SelectItem value="Rejected">Rejected</SelectItem>
              <SelectItem value="Awaiting Quality Check">Awaiting QC</SelectItem>
              <SelectItem value="In Progress">In Progress</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Standard vs Actual Cost Chart */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BarChart3 className="h-4 w-4 text-primary" /> Standard vs Actual Cost Comparison
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="batch" tick={{ fontSize: 12 }} stroke="#94a3b8" />
                <YAxis tick={{ fontSize: 12 }} stroke="#94a3b8" />
                <Tooltip formatter={(v) => formatINR(Number(v))} />
                <Bar dataKey="standardCost" name="Standard Cost" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="actualCost" name="Actual Cost" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Variance Breakdown Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Batch Performance & 4-Way Variance ({filtered.length})
          </CardTitle>
          <CardDescription>
            Price Variance · Quantity Variance · Yield Variance · Labour Variance
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Batch & Recipe</th>
                <th className="pb-3 font-medium">Output (Act / Plan)</th>
                <th className="pb-3 font-medium">Std / Act Cost</th>
                <th className="pb-3 font-medium">Price Var.</th>
                <th className="pb-3 font-medium">Qty Var.</th>
                <th className="pb-3 font-medium">Yield Var.</th>
                <th className="pb-3 font-medium">Labour Var.</th>
                <th className="pb-3 font-medium">QC / Status</th>
                <th className="pb-3 text-right font-medium">Open</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((b) => {
                const recipe = recipes.find((r) => r.id === b.recipeId);
                const ver = recipe?.versions.find((v) => v.id === b.versionId);
                const v = computeBatchVariance(b, ver);
                const qc = b.inspections[0];
                return (
                  <tr key={b.id} className="border-b border-slate-50 hover:bg-slate-50/70">
                    <td className="py-3">
                      <p className="font-mono text-xs font-semibold text-primary">
                        {b.batchNumber}
                      </p>
                      <p className="font-medium text-slate-900">{recipe?.name}</p>
                      <p className="text-xs text-slate-500">
                        v{b.versionNumber} · {b.outlet} · {b.plannedDate}
                      </p>
                      <Badge className={sourceBadgeClass(b.sourceType)}>
                        {productionSourceLabel(b.sourceType)}
                      </Badge>
                      {b.mealPeriod && (
                        <span className="mt-0.5 block text-[10px] text-slate-500">
                          {b.mealPeriod}
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-xs">
                      <strong>{b.actualOutputQty}</strong> / {b.plannedQty} {b.outputUnit}
                    </td>
                    <td className="py-3 text-xs">
                      {formatINR(b.standardCost)}
                      <span className="block font-semibold text-slate-900">
                        {formatINR(b.actualCost)}
                      </span>
                    </td>
                    <td className={cn("py-3 text-xs font-medium", v.priceVariance > 0 ? "text-red-600" : "text-emerald-700")}>
                      {v.priceVariance >= 0 ? "+" : ""}
                      {formatINR(v.priceVariance)}
                    </td>
                    <td className={cn("py-3 text-xs font-medium", v.quantityVariance > 0 ? "text-red-600" : "text-emerald-700")}>
                      {v.quantityVariance >= 0 ? "+" : ""}
                      {formatINR(v.quantityVariance)}
                    </td>
                    <td className="py-3 text-xs">
                      {v.yieldVariancePct >= 0 ? "+" : ""}
                      {round2(v.yieldVariancePct)}%
                    </td>
                    <td className="py-3 text-xs">
                      {v.labourVarianceMinutes >= 0 ? "+" : ""}
                      {v.labourVarianceMinutes}m ({formatINR(v.labourVarianceCost)})
                    </td>
                    <td className="py-3">
                      <Badge className={batchStatusBadgeClass(b.status)}>{b.status}</Badge>
                      {qc && (
                        <span className="mt-1 block text-[11px] text-slate-500">
                          QC: {qc.overallScore}/5
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      <Link href={`/production/batches/${b.id}`}>
                        <Button variant="outline" size="sm">
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Ingredient consumption variance */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Scale className="h-4 w-4 text-primary" /> Ingredient Consumption Variance (
            {usageVariances.length})
          </CardTitle>
          <CardDescription>
            Actual usage versus the approved recipe standard, with cost impact.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-2.5 font-medium">Batch</th>
                <th className="pb-2.5 font-medium">Ingredient</th>
                <th className="pb-2.5 font-medium">Standard</th>
                <th className="pb-2.5 font-medium">Actual</th>
                <th className="pb-2.5 font-medium">Variance</th>
                <th className="pb-2.5 font-medium">Cost Impact</th>
              </tr>
            </thead>
            <tbody>
              {usageVariances.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-xs text-slate-400">
                    No ingredient consumption variance in this filter.
                  </td>
                </tr>
              ) : (
                usageVariances.map(({ batch, usage, varianceQty, varianceValue }) => (
                  <tr key={`${batch.id}-${usage.ingredientId}`} className="border-b border-slate-50">
                    <td className="py-2.5 font-mono text-xs text-primary">{batch.batchNumber}</td>
                    <td className="py-2.5">
                      {itemsById[usage.itemId]?.name ?? usage.itemId}
                    </td>
                    <td className="py-2.5 text-slate-600">
                      {usage.standardQty} {usage.unit}
                    </td>
                    <td className="py-2.5">
                      {usage.actualQty} {usage.unit}
                    </td>
                    <td
                      className={cn(
                        "py-2.5 font-medium",
                        varianceQty > 0 ? "text-red-600" : "text-emerald-700"
                      )}
                    >
                      {varianceQty > 0 ? "+" : ""}
                      {varianceQty} {usage.unit}
                    </td>
                    <td className="py-2.5 text-xs">
                      {formatINR(varianceValue)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Distribution history */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Truck className="h-4 w-4 text-primary" /> Outlet Distribution History (
            {distributionRows.length})
          </CardTitle>
          <CardDescription>
            Issued and received quantities by batch and destination outlet.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-2.5 font-medium">Batch</th>
                <th className="pb-2.5 font-medium">Source</th>
                <th className="pb-2.5 font-medium">Outlet</th>
                <th className="pb-2.5 font-medium">Issued</th>
                <th className="pb-2.5 font-medium">Received</th>
                <th className="pb-2.5 font-medium">Distributed At</th>
                <th className="pb-2.5 font-medium">Total Distributed</th>
              </tr>
            </thead>
            <tbody>
              {distributionRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-xs text-slate-400">
                    No outlet distribution recorded yet.
                  </td>
                </tr>
              ) : (
                distributionRows.map(({ batch, distribution }) => (
                  <tr
                    key={distribution.id}
                    className="border-b border-slate-50"
                  >
                    <td className="py-2.5 font-mono text-xs text-primary">
                      <Link
                        href={`/production/batches/${batch.id}`}
                        className="hover:underline"
                      >
                        {batch.batchNumber}
                      </Link>
                    </td>
                    <td className="py-2.5">
                      <Badge className={sourceBadgeClass(batch.sourceType)}>
                        {batchSourceLabel(batch)}
                      </Badge>
                    </td>
                    <td className="py-2.5">{distribution.outlet}</td>
                    <td className="py-2.5">
                      {distribution.qty} {distribution.unit}
                    </td>
                    <td className="py-2.5">
                      {distribution.receivedQty} {distribution.unit}
                    </td>
                    <td className="py-2.5 text-xs text-slate-600">
                      {distribution.distributedAt.slice(0, 16).replace("T", " ")}
                    </td>
                    <td className="py-2.5 text-xs font-medium">
                      {sumDistributed(batch)} {batch.outputUnit}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Wastage & rejection report */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PackageX className="h-4 w-4 text-primary" /> Wastage & Rejection Report (
            {wastageRows.length})
          </CardTitle>
          <CardDescription>
            Every rejected or wasted quantity with its reason and source batch.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-2.5 font-medium">Batch</th>
                <th className="pb-2.5 font-medium">Type</th>
                <th className="pb-2.5 font-medium">Quantity</th>
                <th className="pb-2.5 font-medium">Reason</th>
                <th className="pb-2.5 font-medium">Recorded At</th>
              </tr>
            </thead>
            <tbody>
              {wastageRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-xs text-slate-400">
                    No wastage or rejection recorded in this filter.
                  </td>
                </tr>
              ) : (
                wastageRows.map(({ batch, wastage }) => (
                  <tr key={wastage.id} className="border-b border-slate-50">
                    <td className="py-2.5 font-mono text-xs text-primary">
                      {batch.batchNumber}
                    </td>
                    <td className="py-2.5">
                      <Badge
                        variant={
                          wastage.reason.toLowerCase().includes("reject")
                            ? "destructive"
                            : "outline"
                        }
                      >
                        {wastage.reason.toLowerCase().includes("reject")
                          ? "Rejection"
                          : "Wastage"}
                      </Badge>
                    </td>
                    <td className="py-2.5 font-medium">
                      {wastage.qty} {wastage.unit}
                    </td>
                    <td className="py-2.5 text-xs text-slate-600">{wastage.reason}</td>
                    <td className="py-2.5 text-xs text-slate-600">
                      {wastage.recordedAt.slice(0, 16).replace("T", " ")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Failed & Rejected Batches */}
      {rejectedBatches.length > 0 && (
        <Card className="border-red-200 bg-red-50/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-red-900">
              <AlertTriangle className="h-4 w-4 text-red-600" /> Failed & Rejected Batches ({rejectedBatches.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {rejectedBatches.map((b) => {
              const recipe = recipes.find((r) => r.id === b.recipeId);
              return (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-white p-3"
                >
                  <div>
                    <span className="font-mono text-xs font-semibold text-red-700">
                      {b.batchNumber}
                    </span>
                    <span className="mx-2 font-medium text-slate-900">{recipe?.name}</span>
                    <span className="text-xs text-slate-500">
                      {b.inspections[0]?.remarks}
                    </span>
                  </div>
                  <span className="font-semibold text-red-700">
                    Loss: {formatINR(b.actualCost)}
                  </span>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
