"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Flame, Eye, BookOpen, CalendarClock, ChefHat } from "lucide-react";
import { useRecipeStore } from "@/store/useRecipeStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { canPerform } from "@/lib/permissions";
import { formatINR } from "@/lib/procurement-utils";
import { batchStatusBadgeClass } from "@/lib/recipe-utils";
import {
  batchSourceLabel,
  isDailySource,
  isEventSource,
  productionSourceLabel,
  sourceBadgeClass,
} from "@/lib/production-utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default function ProductionBatchesListPage() {
  const role = useCatalogueStore((s) => s.role);
  const { recipes, batches } = useRecipeStore();

  const [statusFilter, setStatusFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [mealFilter, setMealFilter] = useState("all");

  const canExecute = canPerform(role, "production.execute");

  const filtered = useMemo(
    () =>
      batches
        .filter((b) => statusFilter === "all" || b.status === statusFilter)
        .filter((b) => mealFilter === "all" || b.mealPeriod === mealFilter)
        .filter((b) => {
          if (sourceFilter === "all") return true;
          if (sourceFilter === "legacy") return !b.sourceType;
          if (sourceFilter === "daily") return isDailySource(b.sourceType);
          if (sourceFilter === "event") return isEventSource(b.sourceType);
          return true;
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [batches, statusFilter, sourceFilter, mealFilter]
  );

  const dailyCount = batches.filter((b) => isDailySource(b.sourceType)).length;
  const orderCount = batches.filter((b) => isEventSource(b.sourceType)).length;
  const onHoldCount = batches.filter((b) => b.status === "On Hold").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-2xl font-semibold text-slate-900">
            Production Batch Execution
          </h2>
          <p className="text-sm text-slate-500">
            Daily and order-based batches share one execution engine. Batches are generated from
            approved production plans and assigned to the kitchen.
          </p>
        </div>
        <Link href="/production/plan">
          <Button className="gap-2">
            <CalendarClock className="h-4 w-4" /> Open Production Plan (R5)
          </Button>
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Daily Forecast Batches</p>
            <p className="text-xl font-semibold">{dailyCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Event Production Batches</p>
            <p className="text-xl font-semibold">{orderCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">On Hold</p>
            <p className="text-xl font-semibold text-orange-700">{onHoldCount}</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          ["all", "All Sources"],
          ["daily", "Daily Production"],
          ["event", "Event Production"],
          ["legacy", "Legacy / Direct"],
        ].map(([value, label]) => (
          <Button
            key={value}
            size="sm"
            variant={sourceFilter === value ? "default" : "outline"}
            onClick={() => setSourceFilter(value)}
          >
            {label}
          </Button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          ["all", "All Meals"],
          ["Breakfast", "Breakfast"],
          ["Lunch", "Lunch"],
          ["Dinner", "Dinner"],
        ].map(([value, label]) => (
          <Button
            key={value}
            size="sm"
            variant={mealFilter === value ? "default" : "outline"}
            onClick={() => setMealFilter(value)}
          >
            {label}
          </Button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          "all",
          "Ready",
          "In Progress",
          "On Hold",
          "Awaiting Quality Check",
          "Adjustment Required",
          "Completed",
          "Rejected",
        ].map((st) => (
          <Button
            key={st}
            size="sm"
            variant={statusFilter === st ? "default" : "outline"}
            onClick={() => setStatusFilter(st)}
            className="capitalize"
          >
            {st}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Flame className="h-4 w-4 text-primary" /> Production Batches ({filtered.length})
          </CardTitle>
          <CardDescription>
            Source type and reference are locked from the production plan for full traceability.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Batch #</th>
                <th className="pb-3 font-medium">Source / Reference</th>
                <th className="pb-3 font-medium">Recipe (Version)</th>
                <th className="pb-3 font-medium">Outlet</th>
                <th className="pb-3 font-medium">Chef</th>
                <th className="pb-3 font-medium">Planned</th>
                <th className="pb-3 font-medium">Actual / Accepted</th>
                <th className="pb-3 font-medium">Cost</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-400">
                    No production batches match this filter.
                  </td>
                </tr>
              ) : (
                filtered.map((b) => {
                  const recipe = recipes.find((r) => r.id === b.recipeId);
                  return (
                    <tr key={b.id} className="border-b border-slate-50 hover:bg-slate-50/70">
                      <td className="py-3 font-mono text-xs font-semibold text-primary">
                        <Link href={`/production/batches/${b.id}`} className="hover:underline">
                          {b.batchNumber}
                        </Link>
                        {b.productionPlanNumber && (
                          <span className="mt-0.5 block text-[10px] font-normal text-slate-500">
                            {b.productionPlanNumber}
                          </span>
                        )}
                      </td>
                      <td className="py-3">
                        <Badge className={sourceBadgeClass(b.sourceType)}>
                          {productionSourceLabel(b.sourceType)}
                        </Badge>
                        <span className="mt-0.5 block text-[11px] text-slate-500">
                          {batchSourceLabel(b)}
                        </span>
                      </td>
                      <td className="py-3">
                        <p className="font-medium text-slate-900">{recipe?.name ?? b.recipeId}</p>
                        <p className="text-xs text-slate-500">
                          {recipe?.code} · v{b.versionNumber} (Locked)
                          {b.mealPeriod ? ` · ${b.mealPeriod}` : ""}
                        </p>
                      </td>
                      <td className="py-3 text-slate-600">{b.outlet}</td>
                      <td className="py-3 text-xs text-slate-600">
                        {b.assignedChef ?? (
                          <span className="inline-flex items-center gap-1 text-slate-400">
                            <ChefHat className="h-3 w-3" /> Unassigned
                          </span>
                        )}
                      </td>
                      <td className="py-3">
                        {b.plannedQty} {b.outputUnit}
                      </td>
                      <td className="py-3">
                        {b.actualOutputQty > 0 ? `${b.actualOutputQty}` : "—"}
                        {b.acceptedQty !== undefined && b.acceptedQty > 0 && (
                          <span className="text-emerald-700"> / {b.acceptedQty}</span>
                        )}{" "}
                        {b.outputUnit}
                      </td>
                      <td className="py-3">{formatINR(b.standardCost)}</td>
                      <td className="py-3">
                        <Badge className={batchStatusBadgeClass(b.status)}>{b.status}</Badge>
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex justify-end gap-1.5">
                          {recipe && (
                            <Link href={`/recipes/${recipe.id}/sop`}>
                              <Button variant="outline" size="sm" className="gap-1">
                                <BookOpen className="h-3.5 w-3.5" /> SOP
                              </Button>
                            </Link>
                          )}
                          <Link href={`/production/batches/${b.id}`}>
                            <Button size="sm" className="gap-1">
                              <Eye className="h-3.5 w-3.5" /> {canExecute ? "Execute" : "View"}
                            </Button>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
