"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Soup, ArrowRight, Boxes, PackageCheck } from "lucide-react";
import { useRecipeStore } from "@/store/useRecipeStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { canPerform } from "@/lib/permissions";
import { round2 } from "@/lib/procurement-utils";
import {
  batchStatusBadgeClass,
  getSemiPreparedStatus,
  semiPreparedBadgeClass,
} from "@/lib/recipe-utils";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { SemiPreparedBatch } from "@/types/recipes";

export default function SemiPreparedStockPage() {
  const { itemsById, role } = useCatalogueStore();
  const stockItems = useStockStore((s) => s.stockItems);
  const {
    recipes,
    batches,
    finishedGoods,
    semiPreparedBatches,
    consumeSemiPreparedBatch,
  } = useRecipeStore();

  const canConsume = canPerform(role, "semiPrepared.consume");
  const [target, setTarget] = useState<SemiPreparedBatch | null>(null);
  const [consumeQty, setConsumeQty] = useState("1");
  const [usedInRef, setUsedInRef] = useState("Kitchen Service");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const sortedBatches = useMemo(
    () =>
      semiPreparedBatches
        .slice()
        .sort((a, b) => a.prepDate.localeCompare(b.prepDate)),
    [semiPreparedBatches]
  );

  const expiringCount = semiPreparedBatches.filter((sp) => {
    const st = getSemiPreparedStatus(sp);
    return st === "Near Expiry" || st === "Expired";
  }).length;

  const rawRows = useMemo(
    () =>
      stockItems
        .map((si) => {
          const item = itemsById[si.itemId];
          const total = round2(
            si.storeStock + (si.outletStock["Outlet A"] ?? 0) + (si.outletStock["Outlet B"] ?? 0)
          );
          return {
            ...si,
            name: item?.name ?? si.itemId,
            unit: item?.baseUnit ?? "",
            total,
            low: total <= si.reorderLevel,
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    [stockItems, itemsById]
  );

  const handleConsume = (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    const res = consumeSemiPreparedBatch(
      target.id,
      Number(consumeQty),
      usedInRef,
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Consumption blocked." });
      setTarget(null);
      return;
    }
    setFeedback({
      type: "success",
      message: `Consumed ${consumeQty} ${target.unit} from ${target.batchNumber} (FIFO verified).`,
    });
    setTarget(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-heading text-2xl font-semibold text-slate-900">
          Finished & Semi-Prepared Stock
        </h2>
        <p className="text-sm text-slate-500">
          Production output, semi-prepared intermediates and raw material availability in one
          traceability view.
        </p>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="grid gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Finished Goods Lines</p>
            <p className="text-xl font-semibold">{finishedGoods.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Final Output Produced</p>
            <p className="text-xl font-semibold">
              {round2(finishedGoods.reduce((s, f) => s + f.qty, 0))}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Semi-Prepared Batches</p>
            <p className="text-xl font-semibold">{semiPreparedBatches.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Near Expiry / Expired</p>
            <p className="text-xl font-semibold text-amber-700">{expiringCount}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PackageCheck className="h-4 w-4 text-primary" /> Finished Goods from Approved Batches
          </CardTitle>
          <CardDescription>
            Accepted quantities released by R7 quality approval. Distribution reduces this stock.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Finished Item</th>
                <th className="pb-3 font-medium">Available Qty</th>
                <th className="pb-3 font-medium">Source Batch</th>
                <th className="pb-3 font-medium">Production Plan</th>
                <th className="pb-3 font-medium">Produced</th>
                <th className="pb-3 font-medium">Expiry</th>
                <th className="pb-3 text-right font-medium">Traceability</th>
              </tr>
            </thead>
            <tbody>
              {finishedGoods.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No finished production stock yet. Pass a batch in R7 to add stock.
                  </td>
                </tr>
              ) : (
                finishedGoods.map((fg) => {
                  const item = itemsById[fg.itemId];
                  const lastRecipe = recipes.find((r) => r.outputItemId === fg.itemId);
                  const lastBatch = batches.find(
                    (b) =>
                      b.status === "Completed" &&
                      recipes.find((r) => r.id === b.recipeId)?.outputItemId === fg.itemId
                  );
                  const lastVersion = lastRecipe?.versions.find(
                    (v) => v.id === lastBatch?.versionId
                  );
                  const producedAt = lastBatch?.endTime ?? lastBatch?.createdAt;
                  const expiryDate = producedAt
                    ? new Date(
                        new Date(producedAt).getTime() +
                          (lastVersion?.shelfLifeHours ?? 24) * 3600 * 1000
                      )
                        .toISOString()
                        .slice(0, 10)
                    : "—";
                  return (
                    <tr key={fg.itemId} className="border-b border-slate-50">
                      <td className="py-3 font-medium text-slate-900">
                        {item?.name ?? fg.itemId}
                      </td>
                      <td className="py-3 font-semibold">
                        {fg.qty} {item?.baseUnit}
                      </td>
                      <td className="py-3 font-mono text-xs text-primary">
                        {lastBatch ? (
                          <Link
                            href={`/production/batches/${lastBatch.id}`}
                            className="hover:underline"
                          >
                            {lastBatch.batchNumber}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="py-3 text-xs text-slate-600">
                        {lastBatch?.productionPlanNumber ?? "—"}
                      </td>
                      <td className="py-3 text-xs text-slate-600">
                        {producedAt?.slice(0, 10) ?? fg.updatedAt.slice(0, 10)}
                      </td>
                      <td className="py-3 text-xs text-slate-600">{expiryDate}</td>
                      <td className="py-3 text-right">
                        {lastBatch && (
                          <Badge className={batchStatusBadgeClass(lastBatch.status)}>
                            {lastBatch.status}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Soup className="h-4 w-4 text-primary" /> Semi-Prepared Batches (
            {sortedBatches.length})
          </CardTitle>
          <CardDescription>
            Sorted oldest-first (FIFO). Expired batches cannot be consumed; production and expiry
            dates preserve traceability.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Batch #</th>
                <th className="pb-3 font-medium">Product</th>
                <th className="pb-3 font-medium">Prep / Consumed / Remaining</th>
                <th className="pb-3 font-medium">Production & Expiry</th>
                <th className="pb-3 font-medium">Shelf Life</th>
                <th className="pb-3 font-medium">Storage</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 text-right font-medium">Consume</th>
              </tr>
            </thead>
            <tbody>
              {sortedBatches.map((sp) => {
                const status = getSemiPreparedStatus(sp);
                const remaining = round2(sp.preparedQty - sp.consumedQty);
                const recipe = recipes.find((r) => r.id === sp.recipeId);
                const item = itemsById[sp.itemId];
                const disabled =
                  !canConsume || status === "Expired" || status === "Fully Consumed";

                return (
                  <tr key={sp.id} className="border-b border-slate-50">
                    <td className="py-3 font-mono text-xs font-semibold text-primary">
                      {sp.batchNumber}
                    </td>
                    <td className="py-3 font-medium text-slate-900">
                      {recipe?.name ?? item?.name ?? sp.itemId}
                      {recipe && (
                        <span className="mt-0.5 block text-[11px] font-normal text-slate-500">
                          {recipe.code}
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-xs">
                      {sp.preparedQty} / {sp.consumedQty} /{" "}
                      <strong className="text-slate-900">
                        {remaining} {sp.unit}
                      </strong>
                    </td>
                    <td className="py-3 text-xs text-slate-600">
                      Prep: {sp.prepDate}
                      <span className="block">Exp: {sp.expiryDate}</span>
                    </td>
                    <td className="py-3 text-xs text-slate-600">{sp.shelfLifeHours}h</td>
                    <td className="py-3 text-xs text-slate-600">{sp.storageLocation}</td>
                    <td className="py-3">
                      <Badge className={semiPreparedBadgeClass(status)}>{status}</Badge>
                    </td>
                    <td className="py-3 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1"
                        disabled={disabled}
                        onClick={() => {
                          setTarget(sp);
                          setConsumeQty(String(Math.min(1, remaining)));
                        }}
                      >
                        Consume <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Boxes className="h-4 w-4 text-primary" /> Raw Material Availability ({rawRows.length})
          </CardTitle>
          <CardDescription>
            Store and outlet balances used by production planning and batch issue.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Ingredient</th>
                <th className="pb-3 font-medium">Main Store</th>
                <th className="pb-3 font-medium">Outlet A</th>
                <th className="pb-3 font-medium">Outlet B</th>
                <th className="pb-3 font-medium">Total</th>
                <th className="pb-3 font-medium">Reorder Level</th>
                <th className="pb-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {rawRows.map((row) => (
                <tr key={row.itemId} className="border-b border-slate-50">
                  <td className="py-2.5 font-medium text-slate-900">{row.name}</td>
                  <td className="py-2.5">
                    {row.storeStock} {row.unit}
                  </td>
                  <td className="py-2.5 text-slate-600">
                    {row.outletStock["Outlet A"] ?? 0}
                  </td>
                  <td className="py-2.5 text-slate-600">
                    {row.outletStock["Outlet B"] ?? 0}
                  </td>
                  <td className="py-2.5 font-semibold">{row.total}</td>
                  <td className="py-2.5 text-slate-600">{row.reorderLevel}</td>
                  <td className="py-2.5">
                    {row.low ? (
                      <Badge variant="destructive">Low Stock</Badge>
                    ) : (
                      <Badge variant="success">Available</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog open={Boolean(target)} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Consume Semi-Prepared Batch · {target?.batchNumber}</DialogTitle>
            <DialogDescription>
              FIFO & expiry checks are enforced automatically.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConsume} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Quantity to Consume ({target?.unit})</Label>
              <Input
                type="number"
                step="0.1"
                min="0.1"
                value={consumeQty}
                onChange={(e) => setConsumeQty(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Consumed Into (Batch / Kitchen Section)</Label>
              <Input
                value={usedInRef}
                onChange={(e) => setUsedInRef(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTarget(null)}>
                Cancel
              </Button>
              <Button type="submit">Confirm Consumption</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
