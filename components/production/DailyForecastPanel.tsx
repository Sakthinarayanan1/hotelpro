"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BrainCircuit,
  CalendarDays,
  CheckCircle2,
  Plus,
  ClipboardList,
  LineChart,
  Save,
  Sparkles,
} from "lucide-react";
import { useRecipeStore } from "@/store/useRecipeStore";
import { useSalesStore } from "@/store/useSalesStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { canPerform, ROLE_LABELS } from "@/lib/permissions";
import { generateForecastLines, confidenceBadgeClass } from "@/lib/forecast";
import { getAvailableSemiPreparedQty } from "@/lib/recipe-utils";
import { isDailySource, PRODUCTION_OUTLETS } from "@/lib/production-utils";
import { round2 } from "@/lib/procurement-utils";
import { MEAL_PERIODS } from "@/types/sales";
import type { ForecastLine, MealPeriod } from "@/types/sales";
import type { FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

interface Props {
  planDate: string;
  onFeedback: (feedback: FeedbackState) => void;
}

function summarizeForecast(lines: ForecastLine[]): string {
  if (lines.length === 0) return "0";
  const byUnit = new Map<string, number>();
  for (const line of lines) {
    byUnit.set(line.unit, round2((byUnit.get(line.unit) ?? 0) + line.aiForecastQty));
  }
  return Array.from(byUnit.entries())
    .map(([unit, qty]) => `${round2(qty)} ${unit}`)
    .join(" + ");
}

export function DailyForecastPanel({ planDate, onFeedback }: Props) {
  const role = useCatalogueStore((s) => s.role);
  const itemsById = useCatalogueStore((s) => s.itemsById);
  const {
    recipes,
    batches,
    productionPlans,
    finishedGoods,
    semiPreparedBatches,
    createProductionPlan,
  } = useRecipeStore();
  const { records, events, decisions, saveForecastDecision } = useSalesStore();
  const canPlan = canPerform(role, "production.plan");
  const [activeMeal, setActiveMeal] = useState<MealPeriod>("Breakfast");
  const [qtyEdits, setQtyEdits] = useState<Record<string, string>>({});
  const [reasonEdits, setReasonEdits] = useState<Record<string, string>>({});

  const forecasts = useMemo(() => {
    const entries = MEAL_PERIODS.map((meal) => {
      const lines = generateForecastLines({
        records,
        events,
        decisions,
        date: planDate,
        mealPeriod: meal,
        recipes,
        itemsById,
        finishedGoods,
        semiPreparedBatches,
        outlets: PRODUCTION_OUTLETS,
      });
      return [meal, lines] as const;
    });
    return Object.fromEntries(entries) as Record<MealPeriod, ForecastLine[]>;
  }, [
    records,
    events,
    decisions,
    planDate,
    recipes,
    itemsById,
    finishedGoods,
    semiPreparedBatches,
  ]);

  // Allocate finished/semi stock once across all three meals. Without this a
  // shared item such as butter chicken would subtract the same stock in lunch
  // and dinner forecasts.
  const allocatedForecasts = useMemo(() => {
    const all = MEAL_PERIODS.flatMap((meal) => forecasts[meal] ?? []).map((line) => ({
      ...line,
    }));
    const byItem = new Map<string, ForecastLine[]>();
    for (const line of all) {
      byItem.set(line.outputItemId, [...(byItem.get(line.outputItemId) ?? []), line]);
    }
    for (const [itemId, itemLines] of Array.from(byItem.entries())) {
      const finished = round2(
        finishedGoods.find((f) => f.itemId === itemId)?.qty ?? 0
      );
      const recipe = recipes.find((r) => r.outputItemId === itemId);
      const semi =
        recipe?.outputType === "Semi-Prepared"
          ? getAvailableSemiPreparedQty(semiPreparedBatches, itemId, planDate)
          : 0;
      const totalForecast = itemLines.reduce((sum, l) => sum + l.aiForecastQty, 0);
      for (const line of itemLines) {
        const share = totalForecast > 0 ? line.aiForecastQty / totalForecast : 0;
        line.finishedQty = round2(finished * share);
        line.semiPreparedQty = round2(semi * share);
        line.suggestedProductionQty =
          line.unit === "NOS"
            ? Math.max(
                0,
                Math.round(line.aiForecastQty - line.finishedQty - line.semiPreparedQty)
              )
            : Math.max(
                0,
                round2(line.aiForecastQty - line.finishedQty - line.semiPreparedQty)
              );
        if (line.decisionStatus === "Pending") {
          line.approvedQty = line.suggestedProductionQty;
        }
      }
    }
    const grouped = MEAL_PERIODS.map((meal) => [
      meal,
      all.filter((line) => line.mealPeriod === meal),
    ] as const);
    return Object.fromEntries(grouped) as Record<MealPeriod, ForecastLine[]>;
  }, [
    forecasts,
    finishedGoods,
    semiPreparedBatches,
    recipes,
    planDate,
  ]);

  const lines = allocatedForecasts[activeMeal] ?? [];
  const allLines = MEAL_PERIODS.flatMap((m) => allocatedForecasts[m] ?? []);
  const activeOutlets = new Set(allLines.map((l) => l.outlet)).size;
  const alerts = allLines.filter(
    (l) => l.eventImpactPct !== 0 || l.confidence === "Low"
  ).length;
  const pendingPlans = productionPlans.filter(
    (p) =>
      isDailySource(p.sourceType) &&
      p.planDate === planDate &&
      (p.status === "Pending Stock Verification" || p.status === "Shortage Flagged")
  ).length;

  const mealPlan = productionPlans.find(
    (p) =>
      isDailySource(p.sourceType) &&
      p.planDate === planDate &&
      p.mealPeriod === activeMeal
  );

  const approvedValue = (line: ForecastLine) =>
    qtyEdits[line.id] !== undefined
      ? Number(qtyEdits[line.id]) || 0
      : line.approvedQty;

  const reasonValue = (line: ForecastLine) =>
    reasonEdits[line.id] !== undefined
      ? reasonEdits[line.id]
      : line.adjustmentReason;

  const lineStatus = (line: ForecastLine): { label: string; tone: string } => {
    const batch = mealPlan
      ? batches.find(
          (b) => b.productionPlanId === mealPlan.id && b.recipeId === line.recipeId
        )
      : undefined;
    if (batch) return { label: batch.status, tone: "bg-indigo-100 text-indigo-800" };
    if (mealPlan) {
      return {
        label: `Plan ${mealPlan.planNumber}`,
        tone: "bg-sky-100 text-sky-800",
      };
    }
    if (line.decisionStatus !== "Pending") {
      return { label: "Approved · awaiting plan", tone: "bg-emerald-100 text-emerald-800" };
    }
    return { label: "Pending Admin", tone: "bg-slate-100 text-slate-700" };
  };

  const handleSaveLine = (line: ForecastLine) => {
    const qty = approvedValue(line);
    const reason = reasonValue(line);
    if (qty < 0) {
      onFeedback({ type: "error", message: "Approved quantity cannot be negative." });
      return;
    }
    if (qty !== line.suggestedProductionQty && !reason.trim()) {
      onFeedback({
        type: "error",
        message: `Add an adjustment reason for ${line.recipeName} at ${line.outlet}.`,
      });
      return;
    }
    const res = saveForecastDecision({
      date: planDate,
      outlet: line.outlet,
      mealPeriod: line.mealPeriod,
      itemId: line.outputItemId,
      approvedQty: qty,
      adjustmentReason: reason,
      actor: ROLE_LABELS[role],
    });
    if (!res.ok) {
      onFeedback({ type: "error", message: res.error ?? "Could not save decision." });
      return;
    }
    setQtyEdits((prev) => ({ ...prev, [line.id]: String(qty) }));
    setReasonEdits((prev) => ({ ...prev, [line.id]: reason }));
    onFeedback({
      type: "success",
      message: `${line.recipeName} · ${line.outlet} approved at ${qty} ${line.unit}.`,
    });
  };

  const handleGenerateMealPlan = () => {
    if (mealPlan) {
      onFeedback({
        type: "error",
        message: `${activeMeal} plan ${mealPlan.planNumber} already exists for ${planDate}.`,
      });
      return;
    }
    const rows = lines
      .map((line) => ({
        line,
        qty: approvedValue(line),
        reason: reasonValue(line).trim(),
      }))
      .filter((r) => r.qty > 0);
    if (rows.length === 0) {
      onFeedback({
        type: "error",
        message: `No approved ${activeMeal.toLowerCase()} quantities to plan.`,
      });
      return;
    }
    const missingReason = rows.find(
      (r) => r.qty !== r.line.suggestedProductionQty && !r.reason
    );
    if (missingReason) {
      onFeedback({
        type: "error",
        message: `Add an adjustment reason for ${missingReason.line.recipeName} at ${missingReason.line.outlet}.`,
      });
      return;
    }

    for (const row of rows) {
      const saved = saveForecastDecision({
        date: planDate,
        outlet: row.line.outlet,
        mealPeriod: activeMeal,
        itemId: row.line.outputItemId,
        approvedQty: row.qty,
        adjustmentReason: row.reason,
        actor: ROLE_LABELS[role],
      });
      if (!saved.ok) {
        onFeedback({
          type: "error",
          message: saved.error ?? "Could not record the Admin decision.",
        });
        return;
      }
    }

    const res = createProductionPlan(
      {
        planDate,
        sourceType: "DAILY_PRODUCTION",
        mealPeriod: activeMeal,
        dailyLines: rows.map((row) => ({
          outlet: row.line.outlet,
          outputItemId: row.line.outputItemId,
          itemName: row.line.itemName,
          recipeId: row.line.recipeId,
          qty: row.qty,
          unit: row.line.unit,
          historicalAverage: row.line.historicalAverage,
          forecastQty: row.line.aiForecastQty,
          adminReason: row.reason,
        })),
      },
      role
    );
    if (!res.ok) {
      onFeedback({ type: "error", message: res.error ?? "Could not generate plan." });
      return;
    }
    setQtyEdits({});
    setReasonEdits({});
    onFeedback({
      type: "success",
      message: `${activeMeal} production plan ${res.code} generated from approved forecast quantities.`,
    });
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-7">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Active Outlets</p>
            <p className="text-xl font-semibold">{activeOutlets}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Predicted Demand</p>
            <p className="text-sm font-semibold leading-tight">
              {summarizeForecast(allLines)}
            </p>
          </CardContent>
        </Card>
        {MEAL_PERIODS.map((meal) => (
          <Card key={meal}>
            <CardContent className="p-4">
              <p className="text-xs text-slate-500">{meal} Forecast</p>
              <p className="text-lg font-semibold">
                {summarizeForecast(allocatedForecasts[meal] ?? [])}
              </p>
            </CardContent>
          </Card>
        ))}
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Pending Plans</p>
            <p className="text-xl font-semibold text-amber-700">{pendingPlans}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">AI Forecast Alerts</p>
            <p className="text-xl font-semibold text-indigo-700">{alerts}</p>
            <p className="text-[10px] text-slate-500">calendar or low confidence</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <BrainCircuit className="h-4 w-4 text-primary" /> AI-Assisted Demand Forecast ·{" "}
                {planDate}
              </CardTitle>
              <CardDescription>
                Outlet-specific, meal-specific demand from recorded sales. AI recommends; Admin
                approves. {alerts} line(s) carry a calendar impact or low confidence.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/production/forecast"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <LineChart className="h-3.5 w-3.5" /> Sales Intelligence
              </Link>
              <Link
                href="/recipes/new"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" /> Add Menu Item
              </Link>
              <Button
                size="sm"
                className="gap-1"
                disabled={!canPlan || lines.length === 0 || Boolean(mealPlan)}
                onClick={handleGenerateMealPlan}
              >
                <ClipboardList className="h-3.5 w-3.5" />
                {mealPlan ? `${activeMeal} Plan Generated` : `Approve ${activeMeal} & Generate Plan`}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {MEAL_PERIODS.map((meal) => (
              <button
                key={meal}
                type="button"
                onClick={() => {
                  setActiveMeal(meal);
                  setQtyEdits({});
                  setReasonEdits({});
                }}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeMeal === meal
                    ? "border-primary bg-primary/5 text-primary"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {meal}
                <span className="ml-1.5 text-[10px] text-slate-400">
                  {(allocatedForecasts[meal] ?? []).length}
                </span>
              </button>
            ))}
            <span className="ml-auto flex items-center gap-1 text-[11px] text-slate-500">
              <Sparkles className="h-3 w-3 text-amber-500" /> Rule-based forecast using recorded
              sales — not an accuracy-validated model
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1180px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                  <th className="pb-3 font-medium">Outlet</th>
                  <th className="pb-3 font-medium">Food Item / AI Rationale</th>
                  <th className="pb-3 font-medium">Historical Average</th>
                  <th className="pb-3 font-medium">Previous Day</th>
                  <th className="pb-3 font-medium">AI Forecast</th>
                  <th className="pb-3 font-medium">Suggested Production</th>
                  <th className="pb-3 font-medium">Admin Approved</th>
                  <th className="pb-3 font-medium">Adjustment Reason</th>
                  <th className="pb-3 font-medium">Production Status</th>
                  <th className="pb-3 text-right font-medium">Save</th>
                </tr>
              </thead>
              <tbody>
                {lines.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-sm text-slate-400">
                      No recorded {activeMeal.toLowerCase()} sales yet. Add outlet sales in Sales
                      Intelligence to generate a forecast.
                    </td>
                  </tr>
                ) : (
                  lines.map((line) => {
                    const status = lineStatus(line);
                    const approved = approvedValue(line);
                    const changed = approved !== line.suggestedProductionQty;
                    return (
                      <tr key={line.id} className="border-b border-slate-50 align-top">
                        <td className="py-3 text-slate-700">{line.outlet}</td>
                        <td className="max-w-[280px] py-3">
                          <p className="font-medium text-slate-900">{line.recipeName}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <Badge className={confidenceBadgeClass(line.confidence)}>
                              {line.confidence} confidence {line.confidenceScore}
                            </Badge>
                            {line.eventImpactPct !== 0 && (
                              <Badge variant="outline" className="gap-1 text-[10px]">
                                <CalendarDays className="h-3 w-3" />
                                {line.eventImpactPct > 0 ? "+" : ""}
                                {line.eventImpactPct}% event
                              </Badge>
                            )}
                            {line.sampleData && (
                              <Badge variant="outline" className="text-[10px]">
                                Sample history
                              </Badge>
                            )}
                          </div>
                          <details className="mt-1.5 text-[11px] text-slate-500">
                            <summary className="cursor-pointer text-primary/80">
                              Why this forecast
                            </summary>
                            <ul className="mt-1 list-disc space-y-0.5 pl-4">
                              {line.reasons.map((reason) => (
                                <li key={reason}>{reason}</li>
                              ))}
                            </ul>
                          </details>
                        </td>
                        <td className="py-3 text-xs text-slate-700">
                          <p className="font-medium">
                            {line.historicalAverage} {line.unit}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            7d {line.avg7} · 30d {line.avg30} · 90d {line.avg90}
                          </p>
                        </td>
                        <td className="py-3 text-slate-700">
                          {line.previousDayQty} {line.unit}
                        </td>
                        <td className="py-3">
                          <p className="font-semibold text-slate-900">
                            {line.aiForecastQty} {line.unit}
                          </p>
                          <p
                            className={`flex items-center gap-0.5 text-[11px] ${
                              line.trendPct > 0
                                ? "text-emerald-700"
                                : line.trendPct < 0
                                ? "text-red-600"
                                : "text-slate-500"
                            }`}
                          >
                            {line.trendPct > 0 ? (
                              <ArrowUpRight className="h-3 w-3" />
                            ) : line.trendPct < 0 ? (
                              <ArrowDownRight className="h-3 w-3" />
                            ) : null}
                            {line.trendPct > 0 ? "+" : ""}
                            {line.trendPct}% recent trend
                          </p>
                        </td>
                        <td className="py-3">
                          <p className="font-semibold text-primary">
                            {line.suggestedProductionQty} {line.unit}
                          </p>
                          {(line.finishedQty > 0 || line.semiPreparedQty > 0) && (
                            <p className="text-[11px] text-slate-500">
                              after {line.finishedQty} finished + {line.semiPreparedQty} semi
                            </p>
                          )}
                        </td>
                        <td className="py-3">
                          <Input
                            type="number"
                            min="0"
                            step={line.unit === "NOS" ? "1" : "0.1"}
                            className="h-8 w-24 text-xs"
                            value={qtyEdits[line.id] ?? String(line.approvedQty)}
                            onChange={(e) =>
                              setQtyEdits((prev) => ({
                                ...prev,
                                [line.id]: e.target.value,
                              }))
                            }
                            disabled={Boolean(mealPlan) || !canPlan}
                          />
                          {changed && (
                            <p className="mt-1 text-[10px] text-amber-700">
                              {approved > line.suggestedProductionQty ? "Increased" : "Reduced"} vs
                              suggestion
                            </p>
                          )}
                        </td>
                        <td className="py-3">
                          <Input
                            className="h-8 w-44 text-xs"
                            placeholder={
                              changed ? "Reason required" : "Optional override reason"
                            }
                            value={reasonValue(line)}
                            onChange={(e) =>
                              setReasonEdits((prev) => ({
                                ...prev,
                                [line.id]: e.target.value,
                              }))
                            }
                            disabled={Boolean(mealPlan) || !canPlan}
                          />
                        </td>
                        <td className="py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${status.tone}`}
                          >
                            {status.label}
                          </span>
                          {mealPlan &&
                            mealPlan.outputLines.some(
                              (l) => l.outputItemId === line.outputItemId
                            ) && (
                              <p className="mt-1 text-[11px] text-slate-500">
                                Planned {mealPlan.outputLines
                                  .filter((l) => l.outputItemId === line.outputItemId)
                                  .reduce((sum, l) => sum + l.demandQty, 0)}{" "}
                                {line.unit}
                              </p>
                            )}
                        </td>
                        <td className="py-3 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1"
                            disabled={Boolean(mealPlan) || !canPlan}
                            onClick={() => handleSaveLine(line)}
                          >
                            <Save className="h-3 w-3" /> Save
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p>
              Calendar impacts are Admin-configured, not externally verified. Forecast confidence
              reflects data coverage and sales variability; it is not a measured prediction
              accuracy. Any quantity changed from the suggestion requires an adjustment reason.
            </p>
          </div>
        </CardContent>
      </Card>

      {mealPlan && (
        <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            {activeMeal} plan <span className="font-mono font-semibold">{mealPlan.planNumber}</span>{" "}
            is generated for {planDate}. Stock Manager can verify ingredients below; the plan stays
            traceable to its approved forecast quantities.
          </p>
        </div>
      )}
    </div>
  );
}
