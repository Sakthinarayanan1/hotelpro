"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Play,
  BookOpen,
  CheckCircle2,
  Trash2,
  Plus,
  Lock,
} from "lucide-react";
import { useRecipeStore } from "@/store/useRecipeStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { canPerform } from "@/lib/permissions";
import { formatINR, round2 } from "@/lib/procurement-utils";
import { batchStatusBadgeClass } from "@/lib/recipe-utils";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default function ProductionBatchDetailPage() {
  const params = useParams();
  const router = useRouter();
  const batchId = String(params.id);

  const { itemsById, role } = useCatalogueStore();
  const {
    recipes,
    batches,
    startProductionBatch,
    updateBatchExecution,
    submitBatchForQualityCheck,
  } = useRecipeStore();

  const batch = batches.find((b) => b.id === batchId);
  const recipe = recipes.find((r) => r.id === batch?.recipeId);

  const [actualOutput, setActualOutput] = useState(
    String(batch?.actualOutputQty || batch?.plannedQty || 0)
  );
  const [labourMins, setLabourMins] = useState(
    String(batch?.actualLabourMinutes || 35)
  );
  const [wasteQty, setWasteQty] = useState("");
  const [wasteReason, setWasteReason] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  if (!batch) {
    return (
      <div className="py-20 text-center">
        <p className="text-slate-500">Production batch not found.</p>
        <Button variant="outline" className="mt-4" onClick={() => router.push("/production/batches")}>
          Back to Batches
        </Button>
      </div>
    );
  }

  const canExecute = canPerform(role, "production.execute");
  const isReady = batch.status === "Ready" || batch.status === "Planned";
  const isRunning =
    batch.status === "In Progress" || batch.status === "Adjustment Required";

  const handleStart = () => {
    const res = startProductionBatch(batch.id, role);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Cannot start batch." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Batch ${batch.batchNumber} started! Raw materials deducted from Module 3 Stock Ledger.`,
    });
  };

  const handleAddWastage = () => {
    const q = Number(wasteQty);
    if (!(q > 0) || !wasteReason.trim()) return;
    updateBatchExecution(batch.id, {
      wastages: [
        ...batch.wastages,
        {
          id: `w-${Date.now()}`,
          qty: q,
          unit: batch.outputUnit,
          reason: wasteReason.trim(),
          recordedAt: new Date().toISOString(),
        },
      ],
    });
    setWasteQty("");
    setWasteReason("");
  };

  const handleSubmitQC = (e: React.FormEvent) => {
    e.preventDefault();
    const res = submitBatchForQualityCheck(
      batch.id,
      Number(actualOutput),
      Number(labourMins)
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Could not submit for QC." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Batch ${batch.batchNumber} submitted to R7 Quality Check! Stock will be released only after QC Pass.`,
    });
  };

  const yieldPct =
    batch.plannedQty > 0
      ? round2(((Number(actualOutput) || 0) / batch.plannedQty) * 100)
      : 0;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link href="/production/batches">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-mono text-2xl font-semibold text-slate-900">
                {batch.batchNumber}
              </h2>
              <Badge className={batchStatusBadgeClass(batch.status)}>{batch.status}</Badge>
              <Badge variant="outline" className="gap-1">
                <Lock className="h-3 w-3" /> {recipe?.code} v{batch.versionNumber}
              </Badge>
            </div>
            <p className="text-sm text-slate-500">
              {recipe?.name} · {batch.outlet} · Planned: {batch.plannedQty} {batch.outputUnit}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {recipe && (
            <Link href={`/recipes/${recipe.id}/sop`}>
              <Button variant="outline" className="gap-2">
                <BookOpen className="h-4 w-4" /> Open Kitchen SOP (R3)
              </Button>
            </Link>
          )}
          {isReady && (
            <Button className="gap-2" disabled={!canExecute} onClick={handleStart}>
              <Play className="h-4 w-4" /> Start Batch & Issue Stock
            </Button>
          )}
        </div>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Planned Output</p>
            <p className="text-xl font-semibold">
              {batch.plannedQty} {batch.outputUnit}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Actual Output</p>
            <p className="text-xl font-semibold">
              {batch.actualOutputQty > 0 ? `${batch.actualOutputQty} ${batch.outputUnit}` : "Pending"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Standard Cost</p>
            <p className="text-xl font-semibold">{formatINR(batch.standardCost)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Actual Running Cost</p>
            <p className="text-xl font-semibold text-primary">{formatINR(batch.actualCost)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Ingredient Consumption */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Ingredient Issue & Actual Consumption</CardTitle>
          <CardDescription>
            Standard quantities are locked from Approved recipe v{batch.versionNumber}. Adjust actual consumption if needed.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-2.5 font-medium">Ingredient</th>
                <th className="pb-2.5 font-medium">Standard Qty</th>
                <th className="pb-2.5 font-medium">Actual Qty</th>
                <th className="pb-2.5 font-medium">Unit Cost</th>
                <th className="pb-2.5 text-right font-medium">Actual Line Cost</th>
              </tr>
            </thead>
            <tbody>
              {batch.ingredientUsages.map((u, idx) => {
                const item = itemsById[u.itemId];
                return (
                  <tr key={u.ingredientId} className="border-b border-slate-50">
                    <td className="py-2.5 font-medium text-slate-900">
                      {item?.name ?? u.itemId}
                      {u.isSemiPrepared && (
                        <Badge variant="outline" className="ml-2 text-[10px]">
                          Semi-Prepared (FIFO)
                        </Badge>
                      )}
                    </td>
                    <td className="py-2.5 text-slate-600">
                      {u.standardQty} {u.unit}
                    </td>
                    <td className="py-2.5">
                      <Input
                        type="number"
                        step="0.01"
                        className="h-8 w-24 text-xs"
                        disabled={!isRunning || !canExecute}
                        value={u.actualQty}
                        onChange={(e) => {
                          const nextVal = Number(e.target.value) || 0;
                          const nextUsages = batch.ingredientUsages.map((row, i) =>
                            i === idx ? { ...row, actualQty: nextVal } : row
                          );
                          updateBatchExecution(batch.id, { ingredientUsages: nextUsages });
                        }}
                      />
                    </td>
                    <td className="py-2.5">{formatINR(u.actualUnitCost)}</td>
                    <td className="py-2.5 text-right font-medium">
                      {formatINR(u.actualQty * u.actualUnitCost)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Wastage & Close Production */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Wastage Log ({batch.wastages.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {isRunning && canExecute && (
              <div className="flex gap-2">
                <Input
                  type="number"
                  step="0.1"
                  placeholder={`Qty (${batch.outputUnit})`}
                  className="w-28"
                  value={wasteQty}
                  onChange={(e) => setWasteQty(e.target.value)}
                />
                <Input
                  placeholder="Wastage reason..."
                  className="flex-1"
                  value={wasteReason}
                  onChange={(e) => setWasteReason(e.target.value)}
                />
                <Button type="button" variant="outline" onClick={handleAddWastage}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            )}
            {batch.wastages.length === 0 ? (
              <p className="text-xs text-slate-400">No wastage logged for this batch.</p>
            ) : (
              batch.wastages.map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                >
                  <span>{w.reason}</span>
                  <Badge variant="destructive">
                    {w.qty} {w.unit}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Close Production & Submit for QC</CardTitle>
            <CardDescription>
              Finished stock is held until Quality Staff passes the batch in R7.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isRunning ? (
              <form onSubmit={handleSubmitQC} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">
                      Actual Output ({batch.outputUnit})
                    </Label>
                    <Input
                      type="number"
                      step="0.1"
                      min="0.1"
                      value={actualOutput}
                      onChange={(e) => setActualOutput(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Actual Labour Minutes</Label>
                    <Input
                      type="number"
                      min="1"
                      value={labourMins}
                      onChange={(e) => setLabourMins(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <p className="text-xs text-slate-600">
                  Calculated Yield: <strong>{yieldPct}%</strong>
                </p>
                <Button type="submit" className="w-full gap-2" disabled={!canExecute}>
                  <CheckCircle2 className="h-4 w-4" /> Submit for Quality Check (R7)
                </Button>
              </form>
            ) : (
              <p className="text-sm text-slate-500">
                Current Status: <strong>{batch.status}</strong>.
                {batch.inspections[0] && (
                  <span className="mt-2 block text-xs text-slate-600">
                    Latest QC ({batch.inspections[0].decision}): “{batch.inspections[0].remarks}”
                  </span>
                )}
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
