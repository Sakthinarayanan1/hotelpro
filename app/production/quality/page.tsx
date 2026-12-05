"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BadgeCheck, CheckCircle2, RotateCcw, XCircle, Truck } from "lucide-react";
import { useRecipeStore } from "@/store/useRecipeStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useOrderPlanningStore } from "@/store/useOrderPlanningStore";
import { canPerform } from "@/lib/permissions";
import { batchStatusBadgeClass, getActiveVersion } from "@/lib/recipe-utils";
import { round2 } from "@/lib/procurement-utils";
import {
  PRODUCTION_OUTLETS,
  batchSourceLabel,
  isEventSource,
  productionSourceLabel,
  sourceBadgeClass,
  sumDistributed,
} from "@/lib/production-utils";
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
import type { ProductionBatch } from "@/types/recipes";

export default function BatchQualityCheckPage() {
  const role = useCatalogueStore((s) => s.role);
  const { recipes, batches, inspectBatch, distributeBatch } = useRecipeStore();
  const markOrderProductionCompleted = useOrderPlanningStore(
    (s) => s.markOrderProductionCompleted
  );

  const canInspect = canPerform(role, "quality.inspect");
  const canDistribute = canPerform(role, "production.distribute");

  const [selectedBatch, setSelectedBatch] = useState<ProductionBatch | null>(null);
  const [scores, setScores] = useState({
    taste: 4,
    salt: 4,
    spice: 4,
    texture: 4,
    colour: 4,
    aroma: 4,
    weightPerUnit: 1,
    coreTempC: 75,
    dispatchTempC: 65,
  });
  const [acceptedQty, setAcceptedQty] = useState("0");
  const [rejectedQty, setRejectedQty] = useState("0");
  const [wastageQty, setWastageQty] = useState("0");
  const [remarks, setRemarks] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const [distTarget, setDistTarget] = useState<ProductionBatch | null>(null);
  const [distOutlet, setDistOutlet] = useState("Main Kitchen");
  const [distQty, setDistQty] = useState("0");
  const [distReceived, setDistReceived] = useState("0");
  const [distNotes, setDistNotes] = useState("");

  const queue = useMemo(
    () => batches.filter((b) => b.status === "Awaiting Quality Check"),
    [batches]
  );

  const distributionQueue = useMemo(
    () =>
      batches.filter((b) => {
        if (b.status !== "Completed" || !b.stockPosted) return false;
        const recipe = recipes.find((r) => r.id === b.recipeId);
        if (recipe?.outputType !== "Finished Dish") return false;
        return round2((b.acceptedQty ?? b.actualOutputQty) - sumDistributed(b)) > 0;
      }),
    [batches, recipes]
  );

  const history = useMemo(
    () => batches.filter((b) => b.inspections.length > 0),
    [batches]
  );

  const openInspection = (b: ProductionBatch) => {
    const r = recipes.find((x) => x.id === b.recipeId);
    const v =
      r?.versions.find((ver) => ver.id === b.versionId) ??
      (r ? getActiveVersion(r) : undefined);
    setSelectedBatch(b);
    setAcceptedQty(String(b.actualOutputQty));
    setRejectedQty("0");
    setWastageQty("0");
    setScores({
      taste: v?.qualitySpec.taste ?? 4,
      salt: v?.qualitySpec.salt ?? 4,
      spice: v?.qualitySpec.spice ?? 3,
      texture: v?.qualitySpec.texture ?? 4,
      colour: v?.qualitySpec.colour ?? 4,
      aroma: v?.qualitySpec.aroma ?? 5,
      weightPerUnit: v?.qualitySpec.expectedWeightPerUnit ?? 1,
      coreTempC: v?.qualitySpec.coreTempC ?? 75,
      dispatchTempC: v?.qualitySpec.dispatchTempC ?? 65,
    });
    setRemarks("");
  };

  const handleDecision = (decision: "Pass" | "Adjust and Recheck" | "Reject") => {
    if (!selectedBatch) return;
    const avg = round2(
      (scores.taste +
        scores.salt +
        scores.spice +
        scores.texture +
        scores.colour +
        scores.aroma) /
        6
    );
    const accepted = Number(acceptedQty) || 0;
    const rejected = Number(rejectedQty) || 0;
    const wastage = Number(wastageQty) || 0;

    const res = inspectBatch(
      selectedBatch.id,
      {
        ...scores,
        overallScore: avg,
        decision,
        remarks:
          remarks.trim() ||
          (decision === "Pass" ? "Meets all quality specs." : ""),
        acceptedQty: decision === "Pass" ? accepted : 0,
        rejectedQty: rejected || (decision === "Reject" ? selectedBatch.actualOutputQty : 0),
        wastageQty: wastage,
      },
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Inspection failed." });
      return;
    }
    setFeedback({
      type: "success",
      message:
        decision === "Pass"
          ? `Batch ${selectedBatch.batchNumber} PASSED. ${accepted} ${selectedBatch.outputUnit} accepted into finished stock; rejected/wastage logged.`
          : decision === "Adjust and Recheck"
          ? `Batch ${selectedBatch.batchNumber} returned to Kitchen Floor for adjustment.`
          : `Batch ${selectedBatch.batchNumber} REJECTED. No stock was added.`,
    });
    setSelectedBatch(null);
  };

  const openDistribution = (b: ProductionBatch) => {
    const remaining = round2(
      (b.acceptedQty ?? b.actualOutputQty) - sumDistributed(b)
    );
    setDistTarget(b);
    setDistQty(String(remaining));
    setDistReceived(String(remaining));
    setDistOutlet(b.outlet || "Main Kitchen");
    setDistNotes("");
  };

  const handleDistribute = (e: React.FormEvent) => {
    e.preventDefault();
    if (!distTarget) return;
    const res = distributeBatch(
      distTarget.id,
      {
        outlet: distOutlet,
        qty: Number(distQty) || 0,
        receivedQty: Number(distReceived) || 0,
        notes: distNotes,
      },
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Distribution failed." });
      return;
    }

    const remainingAfter =
      (distTarget.acceptedQty ?? distTarget.actualOutputQty) -
      sumDistributed(distTarget) -
      (Number(distQty) || 0);
    const siblingBatches = distTarget.sourceRefId
      ? batches.filter((b) => b.sourceRefId === distTarget.sourceRefId)
      : distTarget.productionPlanId
      ? batches.filter((b) => b.productionPlanId === distTarget.productionPlanId)
      : [distTarget];
    const allSiblingsFinished = siblingBatches.every(
      (b) =>
        b.id === distTarget.id || b.status === "Completed" || b.status === "Rejected"
    );

    if (
      isEventSource(distTarget.sourceType) &&
      distTarget.sourceRefId &&
      remainingAfter <= 0.001 &&
      allSiblingsFinished
    ) {
      markOrderProductionCompleted(
        [distTarget.sourceRefId],
        distTarget.batchNumber,
        role
      );
    }

    setFeedback({
      type: "success",
      message: `Distributed ${distQty} ${distTarget.outputUnit} of ${distTarget.batchNumber} to ${distOutlet}${
        isEventSource(distTarget.sourceType)
          ? remainingAfter <= 0.001 && allSiblingsFinished
            ? ". Linked customer order marked Completed."
            : ". Linked order stays open until its remaining batches are fulfilled."
          : "."
      }`,
    });
    setDistTarget(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-heading text-2xl font-semibold text-slate-900">
          Batch Quality Check & Dispatch
        </h2>
        <p className="text-sm text-slate-500">
          Record accepted, rejected and wastage quantities. Only approved output enters finished
          stock; distribution updates outlet stock and order status.
        </p>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BadgeCheck className="h-4 w-4 text-primary" /> Awaiting Quality Inspection (
            {queue.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Batch #</th>
                <th className="pb-3 font-medium">Source</th>
                <th className="pb-3 font-medium">Recipe (Version)</th>
                <th className="pb-3 font-medium">Planned / Actual</th>
                <th className="pb-3 font-medium">Date</th>
                <th className="pb-3 font-medium">Produced By</th>
                <th className="pb-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {queue.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No batches currently awaiting quality inspection.
                  </td>
                </tr>
              ) : (
                queue.map((b) => {
                  const r = recipes.find((x) => x.id === b.recipeId);
                  return (
                    <tr key={b.id} className="border-b border-slate-50">
                      <td className="py-3 font-mono text-xs font-semibold text-primary">
                        <Link href={`/production/batches/${b.id}`} className="hover:underline">
                          {b.batchNumber}
                        </Link>
                      </td>
                      <td className="py-3">
                        <Badge className={sourceBadgeClass(b.sourceType)}>
                          {productionSourceLabel(b.sourceType)}
                        </Badge>
                        {b.mealPeriod && (
                          <span className="mt-0.5 block text-[10px] text-slate-500">
                            {b.mealPeriod}
                          </span>
                        )}
                        <span className="mt-0.5 block text-[11px] text-slate-500">
                          {batchSourceLabel(b)}
                        </span>
                      </td>
                      <td className="py-3">
                        <p className="font-medium text-slate-900">{r?.name}</p>
                        <p className="text-xs text-slate-500">v{b.versionNumber}</p>
                      </td>
                      <td className="py-3">
                        {b.plannedQty} / <strong>{b.actualOutputQty}</strong> {b.outputUnit}
                      </td>
                      <td className="py-3 text-slate-600">{b.plannedDate}</td>
                      <td className="py-3 text-slate-600">
                        {b.assignedChef ?? b.staffName ?? "Kitchen Floor"}
                      </td>
                      <td className="py-3 text-right">
                        <Button
                          size="sm"
                          disabled={!canInspect}
                          onClick={() => openInspection(b)}
                        >
                          Inspect Batch
                        </Button>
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
            <Truck className="h-4 w-4 text-primary" /> Ready for Outlet Distribution (
            {distributionQueue.length})
          </CardTitle>
          <CardDescription>
            QC-approved batches with remaining accepted quantity. Issued and received quantities are
            recorded separately.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Batch #</th>
                <th className="pb-3 font-medium">Source</th>
                <th className="pb-3 font-medium">Accepted</th>
                <th className="pb-3 font-medium">Distributed</th>
                <th className="pb-3 font-medium">Remaining</th>
                <th className="pb-3 font-medium">Destination</th>
                <th className="pb-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {distributionQueue.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No approved finished goods pending distribution.
                  </td>
                </tr>
              ) : (
                distributionQueue.map((b) => {
                  const accepted = round2(b.acceptedQty ?? b.actualOutputQty);
                  const distributed = sumDistributed(b);
                  return (
                    <tr key={b.id} className="border-b border-slate-50">
                      <td className="py-3 font-mono text-xs font-semibold text-primary">
                        {b.batchNumber}
                      </td>
                      <td className="py-3">
                        <Badge className={sourceBadgeClass(b.sourceType)}>
                          {productionSourceLabel(b.sourceType)}
                        </Badge>
                        {b.mealPeriod && (
                          <span className="mt-0.5 block text-[10px] text-slate-500">
                            {b.mealPeriod}
                          </span>
                        )}
                        <span className="mt-0.5 block text-[11px] text-slate-500">
                          {batchSourceLabel(b)}
                        </span>
                      </td>
                      <td className="py-3">
                        {accepted} {b.outputUnit}
                      </td>
                      <td className="py-3 text-slate-600">
                        {distributed} {b.outputUnit}
                      </td>
                      <td className="py-3 font-semibold">
                        {round2(accepted - distributed)} {b.outputUnit}
                      </td>
                      <td className="py-3 text-slate-600">{b.outlet}</td>
                      <td className="py-3 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1"
                          disabled={!canDistribute}
                          onClick={() => openDistribution(b)}
                        >
                          <Truck className="h-3.5 w-3.5" /> Distribute
                        </Button>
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
          <CardTitle className="text-base">Inspection History ({history.length})</CardTitle>
          <CardDescription>
            Accepted, rejected and wastage quantities are preserved for every decision.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-2.5 font-medium">Batch #</th>
                <th className="pb-2.5 font-medium">Recipe</th>
                <th className="pb-2.5 font-medium">Score</th>
                <th className="pb-2.5 font-medium">Accepted / Rejected / Wastage</th>
                <th className="pb-2.5 font-medium">Status</th>
                <th className="pb-2.5 font-medium">Remarks</th>
              </tr>
            </thead>
            <tbody>
              {history.map((b) => {
                const r = recipes.find((x) => x.id === b.recipeId);
                const latest = b.inspections[0];
                return (
                  <tr key={b.id} className="border-b border-slate-50">
                    <td className="py-2.5 font-mono text-xs font-semibold">
                      {b.batchNumber}
                    </td>
                    <td className="py-2.5">{r?.name}</td>
                    <td className="py-2.5 font-medium">{latest.overallScore}/5</td>
                    <td className="py-2.5 text-xs">
                      {latest.acceptedQty ?? b.acceptedQty ?? 0} /{" "}
                      {latest.rejectedQty ?? 0} / {latest.wastageQty ?? 0} {b.outputUnit}
                    </td>
                    <td className="py-2.5">
                      <Badge className={batchStatusBadgeClass(b.status)}>{b.status}</Badge>
                    </td>
                    <td className="py-2.5 text-xs text-slate-600">{latest.remarks}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(selectedBatch)}
        onOpenChange={(o) => !o && setSelectedBatch(null)}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Quality Inspection · {selectedBatch?.batchNumber}</DialogTitle>
            <DialogDescription>
              Score sensory attributes (1–5), record accepted/rejected/wastage quantities, then
              approve or reject the batch.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-3">
            {(["taste", "salt", "spice", "texture", "colour", "aroma"] as const).map((k) => (
              <div key={k} className="space-y-1">
                <Label className="text-xs capitalize">{k} (1–5)</Label>
                <Input
                  type="number"
                  min="1"
                  max="5"
                  value={scores[k]}
                  onChange={(e) =>
                    setScores((s) => ({
                      ...s,
                      [k]: Math.min(5, Math.max(1, Number(e.target.value) || 1)),
                    }))
                  }
                />
              </div>
            ))}
            <div className="space-y-1">
              <Label className="text-xs">Weight / Unit (kg)</Label>
              <Input
                type="number"
                step="0.01"
                value={scores.weightPerUnit}
                onChange={(e) =>
                  setScores((s) => ({ ...s, weightPerUnit: Number(e.target.value) || 0 }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Core Temp (°C)</Label>
              <Input
                type="number"
                value={scores.coreTempC}
                onChange={(e) =>
                  setScores((s) => ({ ...s, coreTempC: Number(e.target.value) || 0 }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Dispatch Temp (°C)</Label>
              <Input
                type="number"
                value={scores.dispatchTempC}
                onChange={(e) =>
                  setScores((s) => ({ ...s, dispatchTempC: Number(e.target.value) || 0 }))
                }
              />
            </div>
          </div>

          <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Quantity Outcome (Actual output: {selectedBatch?.actualOutputQty}{" "}
              {selectedBatch?.outputUnit})
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs">Accepted Qty</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={acceptedQty}
                  onChange={(e) => setAcceptedQty(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Rejected Qty</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={rejectedQty}
                  onChange={(e) => setRejectedQty(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Wastage Qty</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={wastageQty}
                  onChange={(e) => setWastageQty(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">
              Inspection Remarks / Adjustment or Rejection Reason
            </Label>
            <Input
              placeholder="Enter sensory notes, adjustment instructions, or rejection reason..."
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
            />
          </div>

          <DialogFooter className="flex-wrap gap-2">
            <Button
              type="button"
              variant="destructive"
              className="gap-1.5"
              onClick={() => handleDecision("Reject")}
            >
              <XCircle className="h-4 w-4" /> Reject (No Stock)
            </Button>
            <Button
              type="button"
              variant="outline"
              className="gap-1.5"
              onClick={() => handleDecision("Adjust and Recheck")}
            >
              <RotateCcw className="h-4 w-4" /> Adjust & Recheck
            </Button>
            <Button
              type="button"
              variant="accent"
              className="gap-1.5"
              onClick={() => handleDecision("Pass")}
            >
              <CheckCircle2 className="h-4 w-4" /> Pass & Release Accepted Stock
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(distTarget)}
        onOpenChange={(o) => !o && setDistTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Distribute · {distTarget?.batchNumber}</DialogTitle>
            <DialogDescription>
              Move approved finished goods to an outlet. Outlet stock is updated automatically.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleDistribute} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Destination Outlet</Label>
              <select
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                value={distOutlet}
                onChange={(e) => setDistOutlet(e.target.value)}
              >
                {PRODUCTION_OUTLETS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Issued Quantity ({distTarget?.outputUnit})</Label>
                <Input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={distQty}
                  onChange={(e) => {
                    setDistQty(e.target.value);
                    setDistReceived(e.target.value);
                  }}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Received Quantity ({distTarget?.outputUnit})</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={distReceived}
                  onChange={(e) => setDistReceived(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Notes (optional)</Label>
              <Input
                value={distNotes}
                onChange={(e) => setDistNotes(e.target.value)}
                placeholder="Vehicle, chafing dish count, receiver name..."
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDistTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" className="gap-1.5">
                <Truck className="h-4 w-4" /> Confirm Distribution
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
