"use client";

import { useMemo, useState } from "react";
import { Soup, ArrowRight } from "lucide-react";
import { useRecipeStore } from "@/store/useRecipeStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { canPerform } from "@/lib/permissions";
import { round2 } from "@/lib/procurement-utils";
import { getSemiPreparedStatus, semiPreparedBadgeClass } from "@/lib/recipe-utils";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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
  const { recipes, semiPreparedBatches, consumeSemiPreparedBatch } = useRecipeStore();

  const canConsume = canPerform(role, "semiPrepared.consume");
  const [target, setTarget] = useState<SemiPreparedBatch | null>(null);
  const [consumeQty, setConsumeQty] = useState("1");
  const [usedInRef, setUsedInRef] = useState("Kitchen Service");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  // Sort FIFO: oldest prepDate first
  const sortedBatches = useMemo(
    () =>
      semiPreparedBatches
        .slice()
        .sort((a, b) => a.prepDate.localeCompare(b.prepDate)),
    [semiPreparedBatches]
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
          Semi-Prepared Stock (FIFO & Expiry Control)
        </h2>
        <p className="text-sm text-slate-500">
          Track intermediate batters, chutneys, and gravies. Enforces FIFO consumption and blocks expired batches.
        </p>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Soup className="h-4 w-4 text-primary" /> Semi-Prepared Batches ({sortedBatches.length})
          </CardTitle>
          <CardDescription>
            Sorted oldest-first (FIFO). Expired batches cannot be consumed.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Batch #</th>
                <th className="pb-3 font-medium">Product</th>
                <th className="pb-3 font-medium">Prep / Consumed / Rem</th>
                <th className="pb-3 font-medium">Prep & Expiry</th>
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
