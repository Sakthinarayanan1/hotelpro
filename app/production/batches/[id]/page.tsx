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
  ChefHat,
  PauseCircle,
  UserCheck,
  PackageCheck,
} from "lucide-react";
import { useRecipeStore } from "@/store/useRecipeStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { canPerform } from "@/lib/permissions";
import { formatINR, round2 } from "@/lib/procurement-utils";
import { batchStatusBadgeClass } from "@/lib/recipe-utils";
import {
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
    assignBatchChef,
    verifyBatchIngredients,
    holdProductionBatch,
    resumeProductionBatch,
    toggleBatchSopStep,
    materialRequests,
    raiseProductionMaterialRequest,
  } = useRecipeStore();
  const stockItems = useStockStore((s) => s.stockItems);

  const batch = batches.find((b) => b.id === batchId);
  const recipe = recipes.find((r) => r.id === batch?.recipeId);

  const [actualOutput, setActualOutput] = useState("");
  const [labourMins, setLabourMins] = useState("");
  const [wasteQty, setWasteQty] = useState("");
  const [wasteReason, setWasteReason] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [chefDialogOpen, setChefDialogOpen] = useState(false);
  const [chefName, setChefName] = useState(batch?.assignedChef ?? "");
  const [holdDialogOpen, setHoldDialogOpen] = useState(false);
  const [holdReason, setHoldReason] = useState("");
  const [mrDialogOpen, setMrDialogOpen] = useState(false);
  const [mrItemId, setMrItemId] = useState("");
  const [mrRequired, setMrRequired] = useState("0");
  const [mrAvailable, setMrAvailable] = useState("0");
  const [mrReason, setMrReason] = useState("");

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
  const canAssign = canPerform(role, "production.assignChef");
  const isReady = batch.status === "Ready" || batch.status === "Planned";
  const isRunning =
    batch.status === "In Progress" || batch.status === "Adjustment Required";
  const isOnHold = batch.status === "On Hold";
  const sopSteps = recipe?.versions.find((v) => v.id === batch.versionId)?.sopSteps ?? [];
  const distributed = sumDistributed(batch);
  const accepted = batch.acceptedQty ?? batch.actualOutputQty;
  const batchRequests = materialRequests.filter((r) => r.batchId === batch.id);
  const openRequestCount = batchRequests.filter(
    (r) => r.status !== "Fulfilled" && r.status !== "Issued from Store"
  ).length;

  const openMaterialDialog = () => {
    const availableFor = (itemId: string) =>
      stockItems.find((s) => s.itemId === itemId)?.storeStock ??
      itemsById[itemId]?.stock ??
      0;
    const first = batch.ingredientUsages.find(
      (u) => availableFor(u.itemId) < u.standardQty
    );
    const usage = first ?? batch.ingredientUsages[0];
    setMrItemId(usage.itemId);
    setMrRequired(String(usage.standardQty));
    setMrAvailable(String(availableFor(usage.itemId)));
    setMrReason("");
    setMrDialogOpen(true);
  };

  const handleMaterialItemChange = (itemId: string) => {
    const usage = batch.ingredientUsages.find((u) => u.itemId === itemId);
    const available =
      stockItems.find((s) => s.itemId === itemId)?.storeStock ??
      itemsById[itemId]?.stock ??
      0;
    setMrItemId(itemId);
    setMrRequired(String(usage?.standardQty ?? 0));
    setMrAvailable(String(available));
  };

  const handleRaiseMaterialRequest = (e: React.FormEvent) => {
    e.preventDefault();
    const res = raiseProductionMaterialRequest(
      {
        batchId: batch.id,
        itemId: mrItemId,
        requiredQty: Number(mrRequired) || 0,
        availableQty: Number(mrAvailable) || 0,
        reason: mrReason,
      },
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Could not raise request." });
      return;
    }
    setMrDialogOpen(false);
    setFeedback({
      type: "success",
      message: `Urgent material request ${res.code} sent to Store Manager. Batch placed On Hold.`,
    });
  };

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

  const handleVerifyIngredients = () => {
    const res = verifyBatchIngredients(batch.id, role);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Could not verify ingredients." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Ingredients verified for ${batch.batchNumber}. Production can start.`,
    });
  };

  const handleAssignChef = (e: React.FormEvent) => {
    e.preventDefault();
    const res = assignBatchChef(batch.id, chefName);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Could not assign chef." });
      return;
    }
    setChefDialogOpen(false);
    setFeedback({ type: "success", message: `Batch assigned to ${chefName.trim()}.` });
  };

  const handleHold = (e: React.FormEvent) => {
    e.preventDefault();
    const res = holdProductionBatch(batch.id, holdReason, role);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Could not hold batch." });
      return;
    }
    setHoldDialogOpen(false);
    setHoldReason("");
    setFeedback({ type: "success", message: `${batch.batchNumber} placed On Hold.` });
  };

  const handleResume = () => {
    const res = resumeProductionBatch(batch.id, role);
    setFeedback(
      res.ok
        ? { type: "success", message: `${batch.batchNumber} resumed.` }
        : { type: "error", message: res.error ?? "Could not resume batch." }
    );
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
      actualOutput === ""
        ? batch.actualOutputQty || batch.plannedQty
        : Number(actualOutput),
      labourMins === "" ? 35 : Number(labourMins)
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

  const outputForYield =
    actualOutput === ""
      ? batch.actualOutputQty || batch.plannedQty
      : Number(actualOutput) || 0;
  const yieldPct =
    batch.plannedQty > 0
      ? round2((outputForYield / batch.plannedQty) * 100)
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
              <Badge className={sourceBadgeClass(batch.sourceType)}>
                {productionSourceLabel(batch.sourceType)}
              </Badge>
              {batch.mealPeriod && <Badge variant="outline">{batch.mealPeriod}</Badge>}
            </div>
            <p className="text-sm text-slate-500">
              {recipe?.name} · {batch.outlet} · Planned: {batch.plannedQty} {batch.outputUnit}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Source: {batchSourceLabel(batch)}
              {batch.productionPlanNumber ? ` · Plan ${batch.productionPlanNumber}` : ""}
              {isEventSource(batch.sourceType) ? " · Event-order linked" : ""}
              {" · Chef: "}
              {batch.assignedChef ?? "Unassigned"}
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
          <Button
            variant="outline"
            className="gap-2"
            disabled={!canAssign}
            onClick={() => {
              setChefName(batch.assignedChef ?? "");
              setChefDialogOpen(true);
            }}
          >
            <UserCheck className="h-4 w-4" /> {batch.assignedChef ? "Reassign Chef" : "Assign Chef"}
          </Button>
          {(isReady || isRunning) && (
            <Button
              variant="outline"
              className="gap-2"
              disabled={!canExecute}
              onClick={() => setHoldDialogOpen(true)}
            >
              <PauseCircle className="h-4 w-4" /> Hold
            </Button>
          )}
          {canExecute &&
            !isOnHold &&
            batch.status !== "Awaiting Quality Check" &&
            batch.status !== "Completed" &&
            batch.status !== "Rejected" && (
              <Button
                variant="destructive"
                className="gap-2"
                onClick={openMaterialDialog}
              >
                <PackageCheck className="h-4 w-4" /> Urgent Material Request
              </Button>
            )}
          {isOnHold && (
            <Button className="gap-2" disabled={!canExecute} onClick={handleResume}>
              <Play className="h-4 w-4" /> Resume Batch
            </Button>
          )}
          {isReady && !batch.ingredientsVerified && (
            <Button
              variant="outline"
              className="gap-2"
              disabled={!canExecute}
              onClick={handleVerifyIngredients}
            >
              <CheckCircle2 className="h-4 w-4" /> Verify Ingredients
            </Button>
          )}
          {isReady && batch.ingredientsVerified && (
            <Button className="gap-2" disabled={!canExecute} onClick={handleStart}>
              <Play className="h-4 w-4" /> Start Batch & Issue Stock
            </Button>
          )}
        </div>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {isReady && !batch.ingredientsVerified && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Chef must verify the ingredient quantities before cooking can start. Use “Verify
          Ingredients”, then issue stock and start the batch.
        </div>
      )}

      {batch.ingredientsVerified && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          Ingredients verified by {batch.ingredientsVerifiedBy ?? "Chef"}
          {batch.ingredientsVerifiedAt
            ? ` at ${new Date(batch.ingredientsVerifiedAt).toLocaleString()}`
            : ""}
          .
        </div>
      )}

      {isOnHold && (
        <div className="rounded-lg border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-900">
          <strong>Batch On Hold.</strong> {batch.onHoldReason ?? "Waiting for ingredients."} No stock
          has been deducted a second time.
        </div>
      )}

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

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ChefHat className="h-4 w-4 text-primary" /> Preparation Progress
          </CardTitle>
          <CardDescription>
            SOP steps ticked here update kitchen progress against the locked recipe version.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {sopSteps.length === 0 ? (
            <p className="text-xs text-slate-400">No SOP steps available for this version.</p>
          ) : (
            sopSteps.map((step) => {
              const done = batch.sopProgress.completedStepIds.includes(step.id);
              return (
                <button
                  key={step.id}
                  type="button"
                  disabled={!isRunning || !canExecute}
                  onClick={() => toggleBatchSopStep(batch.id, step.id)}
                  className={`flex w-full items-start gap-3 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                    done
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-slate-100 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <CheckCircle2
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      done ? "text-emerald-600" : "text-slate-300"
                    }`}
                  />
                  <span>
                    <strong>
                      Step {step.stepNumber}: {step.instruction}
                    </strong>
                    <span className="mt-0.5 block text-[11px] text-slate-500">
                      {step.equipment} · {step.timeMinutes} min
                      {step.temperatureC ? ` · ${step.temperatureC}°C` : ""}
                      {step.controlPoint ? " · Control point" : ""}
                    </span>
                  </span>
                </button>
              );
            })
          )}
          <p className="text-[11px] text-slate-500">
            Progress: {batch.sopProgress.completedStepIds.length}/{sopSteps.length} steps
          </p>
        </CardContent>
      </Card>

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

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PackageCheck className="h-4 w-4 text-primary" /> Distribution to Outlets
          </CardTitle>
          <CardDescription>
            {batch.status === "Completed"
              ? `Accepted ${accepted} ${batch.outputUnit} · Distributed ${distributed} ${batch.outputUnit}. Release stock from R7 Batch Quality Check.`
              : "Approved output can be distributed after the batch passes quality check in R7."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {(batch.distributions ?? []).length === 0 ? (
            <p className="text-xs text-slate-400">No distribution recorded for this batch.</p>
          ) : (
            batch.distributions!.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
              >
                <span>
                  <strong>{d.outlet}</strong> · {d.distributedAt.slice(0, 16).replace("T", " ")}
                </span>
                <span className="font-medium">
                  Issued {d.qty} / Received {d.receivedQty} {d.unit}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {batchRequests.length > 0 && (
        <Card className={openRequestCount > 0 ? "border-amber-200 bg-amber-50/30" : undefined}>
          <CardHeader>
            <CardTitle className="text-base">
              Urgent Material Requests ({batchRequests.length})
            </CardTitle>
            <CardDescription>
              Store Manager resolves these via store issue, outlet transfer, or urgent purchase.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {batchRequests.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-white px-3 py-2 text-xs"
              >
                <span>
                  <strong className="font-mono text-primary">{r.requestNumber}</strong> ·{" "}
                  {itemsById[r.itemId]?.name ?? r.itemId} · short {r.shortageQty} {r.unit}
                  <span className="mt-0.5 block text-[11px] text-slate-500">{r.reason}</span>
                </span>
                <Badge variant={r.status === "Fulfilled" ? "success" : "outline"}>
                  {r.status}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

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
                      value={
                        actualOutput !== ""
                          ? actualOutput
                          : String(batch.actualOutputQty || batch.plannedQty)
                      }
                      onChange={(e) => setActualOutput(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Actual Labour Minutes</Label>
                    <Input
                      type="number"
                      min="1"
                      value={labourMins !== "" ? labourMins : String(batch.actualLabourMinutes || 35)}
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

      <Dialog open={chefDialogOpen} onOpenChange={setChefDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign Batch to Chef</DialogTitle>
            <DialogDescription>
              The assigned chef sees this batch with order/plan context in Kitchen Production.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAssignChef} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Chef / Kitchen Team</Label>
              <Input
                value={chefName}
                onChange={(e) => setChefName(e.target.value)}
                placeholder="e.g. Chef Ravi (Main Kitchen)"
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setChefDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Assign Chef</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={mrDialogOpen} onOpenChange={setMrDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Urgent Material Request · {batch.batchNumber}</DialogTitle>
            <DialogDescription>
              The Store Manager can transfer from another outlet, issue from Main Store, or raise an
              urgent purchase. The batch stays On Hold until material is available.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRaiseMaterialRequest} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Ingredient</Label>
              <select
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                value={mrItemId}
                onChange={(e) => handleMaterialItemChange(e.target.value)}
              >
                {batch.ingredientUsages.map((u) => (
                  <option key={u.itemId} value={u.itemId}>
                    {itemsById[u.itemId]?.name ?? u.itemId}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Required Qty</Label>
                <Input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={mrRequired}
                  onChange={(e) => setMrRequired(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Available at Main Store</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={mrAvailable}
                  onChange={(e) => setMrAvailable(e.target.value)}
                />
              </div>
            </div>
            <p className="text-xs text-slate-600">
              Shortage:{" "}
              <strong>
                {Math.max(0, Number(mrRequired) - Number(mrAvailable)) || 0}
              </strong>
            </p>
            <div className="space-y-1.5">
              <Label>Reason</Label>
              <Input
                value={mrReason}
                onChange={(e) => setMrReason(e.target.value)}
                placeholder="e.g. Ingredient bin empty mid-production"
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMrDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive">
                Raise Urgent Request
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={holdDialogOpen} onOpenChange={setHoldDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Place Batch On Hold</DialogTitle>
            <DialogDescription>
              Use this when ingredients are unavailable. Resuming will not deduct stock twice.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleHold} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Reason</Label>
              <Input
                value={holdReason}
                onChange={(e) => setHoldReason(e.target.value)}
                placeholder="e.g. Waiting for cream from Main Store"
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setHoldDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive">
                Put On Hold
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
