"use client";

import { useMemo, useState } from "react";
import { BadgeCheck, CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { useRecipeStore } from "@/store/useRecipeStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { canPerform } from "@/lib/permissions";
import { batchStatusBadgeClass, getActiveVersion } from "@/lib/recipe-utils";
import { round2 } from "@/lib/procurement-utils";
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
  const { recipes, batches, inspectBatch } = useRecipeStore();

  const canInspect = canPerform(role, "quality.inspect");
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
  const [remarks, setRemarks] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const queue = useMemo(
    () => batches.filter((b) => b.status === "Awaiting Quality Check"),
    [batches]
  );

  const history = useMemo(
    () => batches.filter((b) => b.inspections.length > 0),
    [batches]
  );

  const openInspection = (b: ProductionBatch) => {
    const r = recipes.find((x) => x.id === b.recipeId);
    const v = r?.versions.find((ver) => ver.id === b.versionId) ?? (r ? getActiveVersion(r) : undefined);
    setSelectedBatch(b);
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
    const res = inspectBatch(
      selectedBatch.id,
      {
        ...scores,
        overallScore: avg,
        decision,
        remarks: remarks.trim() || (decision === "Pass" ? "Meets all quality specs." : ""),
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
          ? `Batch ${selectedBatch.batchNumber} PASSED! Finished output released to Module 3 Stock.`
          : decision === "Adjust and Recheck"
          ? `Batch ${selectedBatch.batchNumber} returned to Kitchen Floor for adjustment.`
          : `Batch ${selectedBatch.batchNumber} REJECTED and logged as wastage (no stock added).`,
    });
    setSelectedBatch(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-heading text-2xl font-semibold text-slate-900">
          Batch Quality Check Queue
        </h2>
        <p className="text-sm text-slate-500">
          Inspect batches against Approved recipe sensory & temperature specs. Finished stock releases only on Pass.
        </p>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Pending Inspection Queue */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BadgeCheck className="h-4 w-4 text-primary" /> Awaiting Quality Inspection ({queue.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Batch #</th>
                <th className="pb-3 font-medium">Recipe (Version)</th>
                <th className="pb-3 font-medium">Planned / Actual Output</th>
                <th className="pb-3 font-medium">Date</th>
                <th className="pb-3 font-medium">Produced By</th>
                <th className="pb-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {queue.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No batches currently awaiting quality inspection.
                  </td>
                </tr>
              ) : (
                queue.map((b) => {
                  const r = recipes.find((x) => x.id === b.recipeId);
                  return (
                    <tr key={b.id} className="border-b border-slate-50">
                      <td className="py-3 font-mono text-xs font-semibold text-primary">
                        {b.batchNumber}
                      </td>
                      <td className="py-3">
                        <p className="font-medium text-slate-900">{r?.name}</p>
                        <p className="text-xs text-slate-500">v{b.versionNumber}</p>
                      </td>
                      <td className="py-3">
                        {b.plannedQty} / <strong>{b.actualOutputQty}</strong> {b.outputUnit}
                      </td>
                      <td className="py-3 text-slate-600">{b.plannedDate}</td>
                      <td className="py-3 text-slate-600">{b.staffName ?? "Kitchen Floor"}</td>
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

      {/* Inspection History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Inspection History ({history.length})</CardTitle>
          <CardDescription>Preserved quality logs across passed, adjusted, and rejected batches.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-2.5 font-medium">Batch #</th>
                <th className="pb-2.5 font-medium">Recipe</th>
                <th className="pb-2.5 font-medium">Latest Score</th>
                <th className="pb-2.5 font-medium">Core / Dispatch Temp</th>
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
                    <td className="py-2.5 font-mono text-xs font-semibold">{b.batchNumber}</td>
                    <td className="py-2.5">{r?.name}</td>
                    <td className="py-2.5 font-medium">{latest.overallScore}/5</td>
                    <td className="py-2.5 text-xs text-slate-600">
                      {latest.coreTempC}°C / {latest.dispatchTempC}°C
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

      {/* Inspection Dialog */}
      <Dialog open={Boolean(selectedBatch)} onOpenChange={(o) => !o && setSelectedBatch(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Quality Inspection · {selectedBatch?.batchNumber}</DialogTitle>
            <DialogDescription>
              Score sensory attributes (1–5) and verify thermal readings against Approved recipe specs.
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

          <div className="space-y-1.5">
            <Label className="text-xs">Inspection Remarks / Adjustment or Rejection Reason</Label>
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
              <XCircle className="h-4 w-4" /> Reject (Log Wastage)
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
              <CheckCircle2 className="h-4 w-4" /> Pass & Release Stock
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
