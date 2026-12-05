"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Flame,
  Layers,
  PackageCheck,
  ShoppingCart,
} from "lucide-react";
import { useRecipeStore } from "@/store/useRecipeStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { useProcurementStore } from "@/store/useProcurementStore";
import { canPerform } from "@/lib/permissions";
import { round2 } from "@/lib/procurement-utils";
import { getAvailableSemiPreparedQty } from "@/lib/recipe-utils";
import {
  productionPlanBadgeClass,
  productionSourceLabel,
  sourceBadgeClass,
} from "@/lib/production-utils";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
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
import type {
  ProductionPlan,
  ProductionPlanIngredient,
  ProductionPlanOutputLine,
} from "@/types/recipes";

function closedPr(status: string | undefined): boolean {
  return ["Completed", "Delivered", "Cancelled", "Rejected"].includes(status ?? "");
}

function prStatusLabel(status: string | undefined, partiallyReceived: boolean): string {
  if (!status) return "Pending";
  if (status === "Completed" || status === "Delivered") return "Received";
  if (partiallyReceived) return "Partially Received";
  if (status === "Approved" || status === "Partially Approved") return "Approved";
  if (
    status === "Ordered" ||
    status === "Partially Ordered" ||
    status === "Placed" ||
    status === "Quoted"
  ) {
    return "Ordered";
  }
  if (status === "Rejected" || status === "Cancelled") return "Rejected";
  return "Pending";
}

export function ProductionPlanCard({ plan }: { plan: ProductionPlan }) {
  const router = useRouter();
  const role = useCatalogueStore((s) => s.role);
  const itemsById = useCatalogueStore((s) => s.itemsById);
  const stockItems = useStockStore((s) => s.stockItems);
  const purchaseRequests = useProcurementStore((s) => s.purchaseRequests);
  const purchaseOrders = useProcurementStore((s) => s.purchaseOrders);
  const {
    verifyProductionPlanStock,
    allocatePlanIngredient,
    createPlanPurchaseRequest,
    createBatchesFromPlan,
    batches,
    productionPlans,
    semiPreparedBatches,
    finishedGoods,
  } = useRecipeStore();

  const [notes, setNotes] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [prOpen, setPrOpen] = useState(false);
  const [prSelected, setPrSelected] = useState<Record<string, boolean>>({});
  const [prQty, setPrQty] = useState<Record<string, string>>({});

  const canVerify = canPerform(role, "production.verifyStock");
  const canPlan = canPerform(role, "production.plan");
  const canAllocate =
    canVerify && plan.status !== "Batches Created" && plan.status !== "Completed";
  const planBatches = useMemo(
    () => batches.filter((b) => b.productionPlanId === plan.id),
    [batches, plan.id]
  );
  const canCreateBatches =
    canPlan &&
    (plan.status === "Stock Verified" ||
      plan.status === "Shortage Flagged" ||
      plan.status === "Batches Created");

  const otherReservingPlans = productionPlans.filter(
    (p) => p.id !== plan.id && p.ingredients.some((i) => i.allocatedQty > 0.001)
  );

  const pr = plan.purchaseRequestCode
    ? purchaseRequests.find((r) => r.code === plan.purchaseRequestCode)
    : undefined;
  const partiallyReceived = pr
    ? purchaseOrders.some((o) => o.requestId === pr.id && o.status === "Partially Delivered")
    : false;
  const prLabel = plan.purchaseRequestCode
    ? prStatusLabel(pr?.status, partiallyReceived)
    : null;
  const prOutstanding = Boolean(
    plan.purchaseRequestCode && (!pr || !closedPr(pr.status))
  );

  const ingredientAvailability = (ing: ProductionPlanIngredient) => {
    const si = stockItems.find((x) => x.itemId === ing.itemId);
    const storeAvail = si ? si.storeStock : itemsById[ing.itemId]?.stock ?? 0;
    const semiAvail = ing.isSemiPrepared
      ? getAvailableSemiPreparedQty(semiPreparedBatches, ing.itemId, plan.planDate)
      : 0;
    const availableQty = round2(storeAvail + semiAvail);
    const reserved = round2(
      otherReservingPlans
        .flatMap((p) => p.ingredients)
        .filter((r) => r.itemId === ing.itemId)
        .reduce((sum, r) => sum + r.allocatedQty, 0)
    );
    const freeAvail = Math.max(0, round2(availableQty - reserved));
    const allocatedQty = Math.max(0, round2(ing.allocatedQty));
    const remainingQty = Math.max(0, round2(ing.requiredQty - allocatedQty));
    // The allocated quantity is part of the same available stock, so do not
    // count it twice when projecting coverage.
    const projectedCovered = Math.min(ing.requiredQty, Math.max(allocatedQty, freeAvail));
    const shortageQty = Math.max(0, round2(ing.requiredQty - projectedCovered));
    const allocatableQty = Math.min(
      remainingQty,
      Math.max(0, round2(freeAvail - allocatedQty))
    );
    return {
      availableQty,
      freeAvail,
      allocatedQty,
      remainingQty,
      allocatableQty,
      shortageQty,
      status:
        shortageQty > 0
          ? "Shortage"
          : allocatedQty + 0.001 >= ing.requiredQty
          ? "Allocated"
          : "Available",
    };
  };

  const lineIngredients = (line: ProductionPlanOutputLine) =>
    plan.ingredients.filter(
      (ing) =>
        ing.usedBy.includes(line.itemName) ||
        Boolean(line.recipeName && ing.usedBy.includes(line.recipeName))
    );

  const lineState = (line: ProductionPlanOutputLine) => {
    if (line.recipeMissing) return "Recipe Missing";
    if (plan.status === "Completed") return "Completed";
    if (plan.status === "Batches Created") return "Batches Created";
    const rows = lineIngredients(line);
    if (rows.length === 0) return "No Ingredient Requirement";
    const views = rows.map((r) => ({ ing: r, view: ingredientAvailability(r) }));
    if (views.every((x) => x.view.shortageQty <= 0.001 && x.view.allocatedQty + 0.001 >= x.ing.requiredQty)) {
      return "Verified & Allocated";
    }
    if (views.some((x) => x.view.shortageQty > 0.001)) return "Shortage";
    return "Pending Verification";
  };

  const shortages = plan.ingredients
    .map((ing) => ({ ing, view: ingredientAvailability(ing) }))
    .filter((x) => x.view.shortageQty > 0);

  const readyLineCount = plan.outputLines.filter(
    (line) => lineState(line) === "Verified & Allocated" || lineState(line) === "No Ingredient Requirement"
  ).length;

  const toggleExpanded = (lineId: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(lineId)) next.delete(lineId);
      else next.add(lineId);
      return next;
    });
  };

  const handleVerify = () => {
    const res = verifyProductionPlanStock(plan.id, notes, role);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Verification failed." });
      return;
    }
    const updated = useRecipeStore
      .getState()
      .productionPlans.find((p) => p.id === plan.id);
    setFeedback({
      type: "success",
      message:
        updated?.status === "Shortage Flagged"
          ? `${plan.planNumber} verified — shortages flagged. Raise a purchase request for selected ingredients.`
          : `${plan.planNumber} verified. Ingredients allocated and ready for batch creation.`,
    });
  };

  const handleAllocate = (ing: ProductionPlanIngredient) => {
    const res = allocatePlanIngredient(plan.id, ing.id, role);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Could not allocate stock." });
      return;
    }
    const name = itemsById[ing.itemId]?.name ?? ing.itemId;
    setFeedback({
      type: "success",
      message: `${name} allocated to ${plan.planNumber}.`,
    });
  };

  const openPurchaseRequest = (itemId?: string) => {
    const selected: Record<string, boolean> = {};
    const quantities: Record<string, string> = {};
    for (const { ing, view } of shortages) {
      selected[ing.itemId] = itemId ? ing.itemId === itemId : true;
      quantities[ing.itemId] = String(view.shortageQty);
    }
    setPrSelected(selected);
    setPrQty(quantities);
    setPrOpen(true);
  };

  const handlePrSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = shortages
      .filter(({ ing }) => prSelected[ing.itemId])
      .map(({ ing }) => ({
        itemId: ing.itemId,
        qty: Number(prQty[ing.itemId] ?? 0),
      }))
      .filter((l) => l.qty > 0);
    if (lines.length === 0) {
      setFeedback({
        type: "error",
        message: "Select at least one shortage ingredient with a quantity.",
      });
      return;
    }
    const res = createPlanPurchaseRequest(plan.id, role, lines);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Could not raise purchase request." });
      return;
    }
    setPrOpen(false);
    setFeedback({
      type: "success",
      message: `Purchase Request ${res.code} sent to the Purchase Manager for ${lines.length} shortage ingredient(s).`,
    });
  };

  const handleBatches = () => {
    const res = createBatchesFromPlan(plan.id, role);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Could not create batches." });
      return;
    }
    setFeedback({ type: "success", message: `${res.code} created.` });
    if (res.id) router.push(`/production/batches/${res.id}`);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex flex-wrap items-center gap-2 text-base">
              <span className="font-mono text-primary">{plan.planNumber}</span>
              <Badge className={sourceBadgeClass(plan.sourceType)}>
                {productionSourceLabel(plan.sourceType)}
              </Badge>
              {plan.mealPeriod && <Badge variant="outline">{plan.mealPeriod}</Badge>}
              <Badge className={productionPlanBadgeClass(plan.status)}>{plan.status}</Badge>
              {plan.purchaseRequestCode && (
                <Badge variant={prLabel === "Received" ? "success" : "outline"}>
                  PR {plan.purchaseRequestCode} · {prLabel}
                </Badge>
              )}
            </CardTitle>
            <CardDescription className="mt-1">
              Production date {plan.planDate} · {plan.sourceRefLabels.join(", ")}
              {plan.mealPeriod ? ` · ${plan.mealPeriod}` : ""}
              {plan.requiredBy ? ` · Required by ${plan.requiredBy}` : ""}
              {plan.forecastGeneratedAt ? " · Generated from approved forecast" : ""}
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {canVerify && plan.status !== "Batches Created" && plan.status !== "Completed" && (
              <Button size="sm" className="gap-1" onClick={handleVerify}>
                <ClipboardCheck className="h-3.5 w-3.5" /> Verify Stock
              </Button>
            )}
            {shortages.length > 0 && canVerify && (
              <Button
                size="sm"
                variant="destructive"
                className="gap-1"
                onClick={() => openPurchaseRequest()}
                disabled={prOutstanding}
                title={
                  prOutstanding
                    ? `Purchase Request ${plan.purchaseRequestCode} is still outstanding`
                    : "Select shortage ingredients and raise a purchase request"
                }
              >
                <ShoppingCart className="h-3.5 w-3.5" /> Raise PR ({shortages.length})
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              className="gap-1"
              disabled={!canCreateBatches}
              onClick={handleBatches}
              title={
                canCreateBatches
                  ? "Generate production batches from this verified plan"
                  : "Verify ingredient stock first"
              }
            >
              <Flame className="h-3.5 w-3.5" /> Create Batches
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <Layers className="h-3.5 w-3.5" /> Menu Items & Ingredient Verification
          </p>
          <p className="flex items-center gap-2 text-xs text-slate-500">
            <span>
              Ready: <strong>{readyLineCount}</strong> / {plan.outputLines.length}
            </span>
            {shortages.length > 0 ? (
              <Badge variant="destructive" className="gap-1">
                <AlertTriangle className="h-3 w-3" /> {shortages.length} shortage
              </Badge>
            ) : (
              <Badge variant="success" className="gap-1">
                <CheckCircle2 className="h-3 w-3" /> No shortages
              </Badge>
            )}
          </p>
        </div>

        <div className="space-y-2">
          {plan.outputLines.length === 0 ? (
            <p className="rounded-lg border border-slate-100 px-3 py-6 text-center text-xs text-slate-400">
              No menu items on this production plan.
            </p>
          ) : (
            plan.outputLines.map((line) => {
              const rows = lineIngredients(line).map((ing) => ({
                ing,
                view: ingredientAvailability(ing),
              }));
              const status = lineState(line);
              const isOpen = expanded.has(line.id);
              const shortageCount = rows.filter((r) => r.view.shortageQty > 0).length;
              const isReady =
                status === "Verified & Allocated" || status === "No Ingredient Requirement";
              const demandText =
                (line.outlets ?? []).length > 0
                  ? (line.outlets ?? [])
                      .map((o) => `${o.outlet} ${o.qty} ${line.unit}`)
                      .join(" · ")
                  : (line.orderRefs ?? []).join(", ");
              const availableFinished = round2(
                finishedGoods.find((f) => f.itemId === line.outputItemId)?.qty ??
                  line.availableFinishedQty
              );
              const availableSemi = round2(
                getAvailableSemiPreparedQty(
                  semiPreparedBatches,
                  line.outputItemId,
                  plan.planDate
                )
              );

              return (
                <div
                  key={line.id}
                  className={
                    shortageCount > 0
                      ? "overflow-hidden rounded-lg border border-red-200"
                      : "overflow-hidden rounded-lg border border-slate-200"
                  }
                >
                  <button
                    type="button"
                    onClick={() => toggleExpanded(line.id)}
                    aria-expanded={isOpen}
                    className="flex w-full flex-col gap-3 px-3 py-3 text-left hover:bg-slate-50/70 md:flex-row md:items-center"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2">
                      <ChevronDown
                        className={`mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-slate-900">
                            {line.recipeName ?? line.itemName}
                          </span>
                          {line.mealPeriod && (
                            <Badge variant="outline" className="text-[10px]">
                              {line.mealPeriod}
                            </Badge>
                          )}
                          {shortageCount > 0 && (
                            <Badge variant="destructive" className="text-[10px]">
                              {shortageCount} shortage
                            </Badge>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          Outlet demand: {demandText || "—"}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {line.recipeMissing
                            ? "No approved recipe"
                            : `${line.recipeCode} v${line.recipeVersion} · ${line.recipeName ?? line.itemName}`}
                        </p>
                      </div>
                    </div>

                    <div className="grid shrink-0 grid-cols-2 gap-x-4 gap-y-1 text-[11px] md:grid-cols-4">
                      <div>
                        <p className="text-slate-400">Required</p>
                        <p className="font-semibold text-slate-800">
                          {line.demandQty} {line.unit}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-400">Available F / S</p>
                        <p className="text-slate-700">
                          {availableFinished} / {availableSemi}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-400">Net Production</p>
                        <p className="font-semibold text-slate-800">
                          {line.netQty} {line.unit}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-400">Verification</p>
                        <Badge
                          variant={
                            isReady
                              ? "success"
                              : status === "Shortage" || status === "Recipe Missing"
                              ? "destructive"
                              : "outline"
                          }
                          className="mt-0.5 gap-1 text-[10px]"
                        >
                          {isReady && <CheckCircle2 className="h-3 w-3" />}
                          {status === "Shortage" && <AlertTriangle className="h-3 w-3" />}
                          {status}
                        </Badge>
                      </div>
                    </div>
                  </button>

                  <div
                    className={`grid transition-all duration-200 ease-out ${
                      isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                    }`}
                  >
                    <div className="overflow-hidden">
                      <div className="border-t border-slate-100 bg-white px-3 py-3">
                        {rows.length === 0 ? (
                          <p className="py-2 text-center text-xs text-slate-400">
                            No ingredient requirement — available finished/semi stock covers this item.
                          </p>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full min-w-[760px] text-sm">
                              <thead>
                                <tr className="text-left text-[11px] text-slate-500">
                                  <th className="pb-2 font-medium">Ingredient</th>
                                  <th className="pb-2 font-medium">Required</th>
                                  <th className="pb-2 font-medium">Available</th>
                                  <th className="pb-2 font-medium">Allocated</th>
                                  <th className="pb-2 font-medium">Shortage</th>
                                  <th className="pb-2 font-medium">Unit</th>
                                  <th className="pb-2 font-medium">Availability</th>
                                  <th className="pb-2 text-right font-medium">Action</th>
                                </tr>
                              </thead>
                              <tbody>
                                {rows.map(({ ing, view }) => (
                                  <tr
                                    key={ing.id}
                                    className={
                                      view.shortageQty > 0
                                        ? "border-t border-red-100 bg-red-50/50"
                                        : "border-t border-slate-50"
                                    }
                                  >
                                    <td className="py-2 pr-2">
                                      <span className="font-medium text-slate-900">
                                        {itemsById[ing.itemId]?.name ?? ing.itemId}
                                      </span>
                                      {ing.isSemiPrepared && (
                                        <Badge variant="outline" className="ml-1.5 text-[10px]">
                                          Semi-Prepared
                                        </Badge>
                                      )}
                                    </td>
                                    <td className="py-2 pr-2">
                                      {ing.requiredQty} {ing.unit}
                                    </td>
                                    <td className="py-2 pr-2 text-slate-600">
                                      {view.availableQty} {ing.unit}
                                    </td>
                                    <td className="py-2 pr-2">
                                      {view.allocatedQty} {ing.unit}
                                    </td>
                                    <td
                                      className={`py-2 pr-2 font-semibold ${
                                        view.shortageQty > 0 ? "text-red-600" : "text-slate-500"
                                      }`}
                                    >
                                      {view.shortageQty > 0
                                        ? `${view.shortageQty} ${ing.unit}`
                                        : "0"}
                                    </td>
                                    <td className="py-2 pr-2 text-slate-500">{ing.unit}</td>
                                    <td className="py-2 pr-2">
                                      {view.shortageQty > 0 ? (
                                        <Badge variant="destructive">Shortage</Badge>
                                      ) : view.allocatedQty + 0.001 >= ing.requiredQty ? (
                                        <Badge variant="success" className="gap-1">
                                          <CheckCircle2 className="h-3 w-3" /> Allocated
                                        </Badge>
                                      ) : (
                                        <Badge variant="outline">Available</Badge>
                                      )}
                                    </td>
                                    <td className="py-2 text-right">
                                      <div className="flex justify-end gap-1">
                                        {canAllocate &&
                                          view.allocatableQty > 0.001 &&
                                          view.allocatedQty + 0.001 < ing.requiredQty && (
                                            <Button
                                              size="sm"
                                              variant="outline"
                                              className="h-7 gap-1 text-[11px]"
                                              onClick={() => handleAllocate(ing)}
                                            >
                                              <PackageCheck className="h-3 w-3" /> Allocate
                                            </Button>
                                          )}
                                        {canVerify &&
                                          view.shortageQty > 0 &&
                                          !prOutstanding && (
                                            <Button
                                              size="sm"
                                              variant="destructive"
                                              className="h-7 gap-1 text-[11px]"
                                              onClick={() => openPurchaseRequest(ing.itemId)}
                                            >
                                              <ShoppingCart className="h-3 w-3" /> Request
                                            </Button>
                                          )}
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                        <p className="mt-2 text-[11px] text-slate-500">
                          Availability is live from Module 3 store and semi-prepared stock. Allocation
                          reserves the quantity for this plan only; stock is deducted when a batch starts.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {canVerify && plan.status !== "Batches Created" && plan.status !== "Completed" && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input
              placeholder="Store verification notes (optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="sm:max-w-sm"
            />
            <p className="text-xs text-slate-500">
              Verification reserves stock for this plan only; inventory is deducted once when a batch starts.
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3 text-xs">
          <span className="text-slate-500">
            Batches: <strong>{planBatches.length}</strong>
          </span>
          {planBatches.map((b) => (
            <Link
              key={b.id}
              href={`/production/batches/${b.id}`}
              className="font-mono text-primary hover:underline"
            >
              {b.batchNumber} ({b.status})
            </Link>
          ))}
          {plan.storeNotes && (
            <span className="text-slate-500">Store note: {plan.storeNotes}</span>
          )}
        </div>
      </CardContent>

      <Dialog open={prOpen} onOpenChange={setPrOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Raise Purchase Request · {plan.planNumber}</DialogTitle>
            <DialogDescription>
              Only shortage ingredients are shown. Adjust the requested quantities before sending
              the request to the Purchase Manager.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handlePrSubmit} className="space-y-3">
            <div className="max-h-[50vh] overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-50">
                  <tr className="text-left text-[11px] text-slate-500">
                    <th className="px-3 py-2 font-medium">Include</th>
                    <th className="px-3 py-2 font-medium">Ingredient</th>
                    <th className="px-3 py-2 font-medium">Required</th>
                    <th className="px-3 py-2 font-medium">Available</th>
                    <th className="px-3 py-2 font-medium">Shortage</th>
                    <th className="px-3 py-2 font-medium">Request Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {shortages.map(({ ing, view }) => (
                    <tr key={ing.id} className="border-t border-slate-100">
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={Boolean(prSelected[ing.itemId])}
                          onChange={(e) =>
                            setPrSelected((prev) => ({
                              ...prev,
                              [ing.itemId]: e.target.checked,
                            }))
                          }
                        />
                      </td>
                      <td className="px-3 py-2">
                        <p className="font-medium text-slate-900">
                          {itemsById[ing.itemId]?.name ?? ing.itemId}
                        </p>
                        <p className="text-[11px] text-slate-500">{ing.usedBy.join(", ")}</p>
                      </td>
                      <td className="px-3 py-2">
                        {ing.requiredQty} {ing.unit}
                      </td>
                      <td className="px-3 py-2">
                        {view.availableQty} {ing.unit}
                      </td>
                      <td className="px-3 py-2 font-semibold text-red-600">
                        {view.shortageQty} {ing.unit}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1">
                          <Input
                            type="number"
                            min="0.01"
                            step="0.01"
                            className="h-8 w-24"
                            value={prQty[ing.itemId] ?? ""}
                            onChange={(e) =>
                              setPrQty((prev) => ({
                                ...prev,
                                [ing.itemId]: e.target.value,
                              }))
                            }
                          />
                          <span className="text-[11px] text-slate-500">{ing.unit}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-slate-500">
              Urgency: Urgent · Plan {plan.planNumber} ({plan.id}) · Request includes plan ID,
              recipe/menu item, required, available and shortage quantities.
            </p>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPrOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" className="gap-1">
                <ShoppingCart className="h-3.5 w-3.5" /> Send Purchase Request
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
