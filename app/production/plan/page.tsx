"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  AlertTriangle,
  CheckCircle2,
  ShoppingCart,
  Flame,
  Plus,
} from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useRecipeStore } from "@/store/useRecipeStore";
import { canPerform } from "@/lib/permissions";
import { round2 } from "@/lib/procurement-utils";
import {
  getApprovedVersion,
  getAvailableSemiPreparedQty,
  scaleIngredientQty,
} from "@/lib/recipe-utils";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default function ProductionPlanPage() {
  const router = useRouter();
  const { itemsById, role } = useCatalogueStore();
  const stockItems = useStockStore((s) => s.stockItems);
  const createMultiItemRequest = useProcurementStore((s) => s.createMultiItemRequest);
  const {
    recipes,
    outletDemands,
    semiPreparedBatches,
    createProductionBatch,
  } = useRecipeStore();

  const canPlan = canPerform(role, "production.plan");
  const [planDate, setPlanDate] = useState("2026-12-03");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const getStoreAvailable = (itemId: string) => {
    const si = stockItems.find((s) => s.itemId === itemId);
    if (si) return si.storeStock;
    return itemsById[itemId]?.stock ?? 0;
  };

  // Aggregate outlet demands by outputItemId
  const planRows = useMemo(() => {
    const dayDemands = outletDemands.filter((d) => d.date === planDate);
    const grouped = new Map<
      string,
      { outputItemId: string; outlets: { outlet: string; qty: number }[]; totalDemand: number; unit: string }
    >();

    for (const d of dayDemands) {
      const existing = grouped.get(d.outputItemId) ?? {
        outputItemId: d.outputItemId,
        outlets: [],
        totalDemand: 0,
        unit: d.unit,
      };
      existing.outlets.push({ outlet: d.outlet, qty: d.requestedQty });
      existing.totalDemand += d.requestedQty;
      grouped.set(d.outputItemId, existing);
    }

    return Array.from(grouped.values()).map((g) => {
      const item = itemsById[g.outputItemId];
      const availableFinished =
        getAvailableSemiPreparedQty(semiPreparedBatches, g.outputItemId) ||
        Math.min(getStoreAvailable(g.outputItemId), 0); // Finished dish stock starts at 0 unless pre-made
      const netRequired = Math.max(0, round2(g.totalDemand - availableFinished));
      const recipe = recipes.find((r) => r.outputItemId === g.outputItemId);
      const approved = recipe ? getApprovedVersion(recipe) : undefined;

      return {
        ...g,
        itemName: item?.name ?? g.outputItemId,
        availableFinished,
        netRequired,
        recipe,
        approved,
        recipeMissing: !approved,
      };
    });
  }, [outletDemands, planDate, itemsById, recipes, semiPreparedBatches, stockItems]);

  // Aggregate raw material requirements across all planned recipes with Approved versions
  const aggregatedIngredients = useMemo(() => {
    const reqMap = new Map<
      string,
      {
        itemId: string;
        unit: string;
        requiredQty: number;
        usedBy: string[];
        isSemiPrepared: boolean;
      }
    >();

    for (const row of planRows) {
      if (!row.approved || row.netRequired <= 0) continue;
      const ratio =
        row.approved.outputQty > 0 ? row.netRequired / row.approved.outputQty : 1;

      for (const ing of row.approved.ingredients) {
        const qty = scaleIngredientQty(ing, ratio);
        const cur = reqMap.get(ing.itemId) ?? {
          itemId: ing.itemId,
          unit: ing.unit,
          requiredQty: 0,
          usedBy: [],
          isSemiPrepared: Boolean(ing.isSemiPrepared),
        };
        cur.requiredQty = round2(cur.requiredQty + qty);
        if (!cur.usedBy.includes(row.itemName)) cur.usedBy.push(row.itemName);
        reqMap.set(ing.itemId, cur);
      }
    }

    return Array.from(reqMap.values()).map((r) => {
      const item = itemsById[r.itemId];
      const spAvail = r.isSemiPrepared
        ? getAvailableSemiPreparedQty(semiPreparedBatches, r.itemId)
        : 0;
      const storeAvail = getStoreAvailable(r.itemId);
      const totalAvail = round2(spAvail + storeAvail);
      const shortfall = Math.max(0, round2(r.requiredQty - totalAvail));
      return {
        ...r,
        itemName: item?.name ?? r.itemId,
        spAvail,
        storeAvail,
        totalAvail,
        shortfall,
      };
    });
  }, [planRows, itemsById, semiPreparedBatches, stockItems]);

  const shortages = aggregatedIngredients.filter((a) => a.shortfall > 0);

  const handleRaisePR = () => {
    if (shortages.length === 0) return;
    const res = createMultiItemRequest(
      {
        department: "Main Kitchen",
        priority: "Urgent",
        notes: `Auto-generated from R5 Production Plan (${planDate}) for ingredient shortages`,
        items: shortages.map((s) => {
          const item = itemsById[s.itemId];
          const pack = item?.packs[0];
          const packFactor = pack && pack.factor > 0 ? pack.factor : 1;
          return {
            itemId: s.itemId,
            packId: pack?.id ?? "pack-1",
            requestedQty: Math.max(1, Math.ceil(s.shortfall / packFactor)),
            remarks: `Production shortfall: ${s.shortfall} ${s.unit}`,
          };
        }),
      },
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Failed to raise purchase request." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Purchase Request ${res.code} created in Module 2 for ${shortages.length} shortage item(s).`,
    });
  };

  const handleCreateBatch = (recipeId: string, qty: number, outlet: string) => {
    const res = createProductionBatch(
      { recipeId, plannedDate: planDate, plannedQty: qty, outlet },
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Failed to create batch." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Production Batch ${res.code} created and ready for Kitchen Floor.`,
    });
    if (res.id) router.push(`/production/batches/${res.id}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-2xl font-semibold text-slate-900">
            Production Plan & Material Requirements
          </h2>
          <p className="text-sm text-slate-500">
            Net Production = Total Outlet Demand − Available Finished/Semi-Prepared Stock. Shared ingredients aggregated.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={planDate}
            onChange={(e) => setPlanDate(e.target.value)}
            className="w-44"
          />
          {shortages.length > 0 && (
            <Button
              variant="destructive"
              className="gap-1.5"
              disabled={!canPlan}
              onClick={handleRaisePR}
            >
              <ShoppingCart className="h-4 w-4" /> Raise Purchase Request ({shortages.length})
            </Button>
          )}
        </div>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Production Demand Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarClock className="h-4 w-4 text-primary" /> Planned Output Demand ({planDate})
          </CardTitle>
          <CardDescription>
            Items without an Approved recipe are flagged as Recipe Missing and cannot start production.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Menu Item</th>
                <th className="pb-3 font-medium">Outlets</th>
                <th className="pb-3 font-medium">Total Demand</th>
                <th className="pb-3 font-medium">Avail. Stock</th>
                <th className="pb-3 font-medium">Net Req.</th>
                <th className="pb-3 font-medium">Approved Recipe</th>
                <th className="pb-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {planRows.map((row) => {
                // Check if all ingredients for this specific recipe have sufficient stock
                const hasShortage = row.approved
                  ? row.approved.ingredients.some((ing) => {
                      const agg = aggregatedIngredients.find((a) => a.itemId === ing.itemId);
                      return (agg?.shortfall ?? 0) > 0;
                    })
                  : true;

                return (
                  <tr key={row.outputItemId} className="border-b border-slate-50">
                    <td className="py-3 font-medium text-slate-900">{row.itemName}</td>
                    <td className="py-3 text-xs text-slate-600">
                      {row.outlets.map((o) => `${o.outlet} (${o.qty})`).join(", ")}
                    </td>
                    <td className="py-3">
                      {row.totalDemand} {row.unit}
                    </td>
                    <td className="py-3 text-slate-600">
                      {row.availableFinished} {row.unit}
                    </td>
                    <td className="py-3 font-semibold text-slate-900">
                      {row.netRequired} {row.unit}
                    </td>
                    <td className="py-3">
                      {row.recipeMissing ? (
                        <Badge variant="destructive" className="gap-1">
                          <AlertTriangle className="h-3 w-3" /> Recipe Missing
                        </Badge>
                      ) : (
                        <Badge variant="success">
                          {row.recipe?.code} v{row.approved?.versionNumber}
                        </Badge>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      {row.recipeMissing ? (
                        <Link href="/recipes/new">
                          <Button size="sm" variant="outline" className="gap-1">
                            <Plus className="h-3.5 w-3.5" /> Create Recipe
                          </Button>
                        </Link>
                      ) : (
                        <Button
                          size="sm"
                          className="gap-1.5"
                          disabled={!canPlan || hasShortage || row.netRequired <= 0}
                          onClick={() =>
                            handleCreateBatch(
                              row.recipe!.id,
                              row.netRequired,
                              row.outlets[0]?.outlet ?? "Main Kitchen"
                            )
                          }
                          title={
                            hasShortage
                              ? "Cannot start batch: ingredient shortage detected"
                              : "Create Production Batch"
                          }
                        >
                          <Flame className="h-3.5 w-3.5" /> Create Batch
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Aggregated Raw Material Requirements */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Aggregated Raw Material & Semi-Prepared Requirements ({aggregatedIngredients.length})
          </CardTitle>
          <CardDescription>
            Shared ingredients across multiple recipes are combined before checking Module 3 Store & R8 Semi-Prepared stock.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Ingredient</th>
                <th className="pb-3 font-medium">Used By Recipes</th>
                <th className="pb-3 font-medium">Total Required</th>
                <th className="pb-3 font-medium">Store + Semi-Prep Avail.</th>
                <th className="pb-3 font-medium">Shortfall</th>
                <th className="pb-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {aggregatedIngredients.map((ing) => (
                <tr key={ing.itemId} className="border-b border-slate-50">
                  <td className="py-2.5 font-medium text-slate-900">
                    {ing.itemName}
                    {ing.isSemiPrepared && (
                      <Badge variant="outline" className="ml-2 text-[10px]">
                        Semi-Prepared
                      </Badge>
                    )}
                  </td>
                  <td className="py-2.5 text-xs text-slate-500">{ing.usedBy.join(", ")}</td>
                  <td className="py-2.5 font-semibold">
                    {ing.requiredQty} {ing.unit}
                  </td>
                  <td className="py-2.5 text-slate-600">
                    {ing.totalAvail} {ing.unit}
                    {ing.spAvail > 0 && (
                      <span className="ml-1 text-xs text-emerald-700">
                        ({ing.spAvail} semi-prep)
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 font-semibold text-red-600">
                    {ing.shortfall > 0 ? `${ing.shortfall} ${ing.unit}` : "0"}
                  </td>
                  <td className="py-2.5">
                    {ing.shortfall > 0 ? (
                      <Badge variant="destructive" className="gap-1">
                        <AlertTriangle className="h-3 w-3" /> Purchase Required
                      </Badge>
                    ) : (
                      <Badge variant="success" className="gap-1">
                        <CheckCircle2 className="h-3 w-3" /> Sufficient
                      </Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
