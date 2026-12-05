"use client";

import { useMemo, useState } from "react";
import {
  CalendarClock,
  Plus,
  ClipboardList,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  ChefHat,
  Users,
  PencilLine,
  Truck,
  PackageCheck,
} from "lucide-react";
import { useRecipeStore } from "@/store/useRecipeStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useOrderPlanningStore } from "@/store/useOrderPlanningStore";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useStockStore } from "@/store/useStockStore";
import { canPerform } from "@/lib/permissions";
import {
  getApprovedVersion,
  getAvailableSemiPreparedQty,
} from "@/lib/recipe-utils";
import { round2 } from "@/lib/procurement-utils";
import {
  DEFAULT_PLAN_DATE,
  isDailySource,
  isEventSource,
  PRODUCTION_OUTLETS,
} from "@/lib/production-utils";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { ProductionPlanCard } from "@/components/production/ProductionPlanCard";
import { DailyForecastPanel } from "@/components/production/DailyForecastPanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { CustomerOrder } from "@/types/order-planning";
import type { MealPeriod } from "@/types/sales";
import type { ProductionOutlet } from "@/types/recipes";

type ReviewMode = "modify" | "reject" | null;

export default function ProductionPlanPage() {
  const role = useCatalogueStore((s) => s.role);
  const itemsById = useCatalogueStore((s) => s.itemsById);
  const {
    recipes,
    outletDemands,
    productionPlans,
    finishedGoods,
    semiPreparedBatches,
    upsertOutletDemand,
    createProductionPlan,
    materialRequests,
    resolveProductionMaterialRequest,
  } = useRecipeStore();
  const {
    orders,
    confirmOrder,
    linkOrderToProductionPlan,
    requestOrderModification,
    rejectCustomerOrder,
  } = useOrderPlanningStore();

  const purchaseRequests = useProcurementStore((s) => s.purchaseRequests);
  const stockItems = useStockStore((s) => s.stockItems);
  const canPlan = canPerform(role, "production.plan");
  const canVerify = canPerform(role, "production.verifyStock");
  const [planDate, setPlanDate] = useState(DEFAULT_PLAN_DATE);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [demandOpen, setDemandOpen] = useState(false);
  const [demandOutlet, setDemandOutlet] = useState<ProductionOutlet>("Outlet A");
  const [demandRecipeId, setDemandRecipeId] = useState(
    recipes.find((r) => getApprovedVersion(r))?.id ?? recipes[0]?.id ?? ""
  );
  const [demandQty, setDemandQty] = useState("50");
  const [reviewOrder, setReviewOrder] = useState<CustomerOrder | null>(null);
  const [reviewMode, setReviewMode] = useState<ReviewMode>(null);
  const [reviewReason, setReviewReason] = useState("");

  const dayDemands = useMemo(
    () => outletDemands.filter((d) => d.date === planDate),
    [outletDemands, planDate]
  );

  const dailyRows = useMemo(() => {
    const grouped = new Map<
      string,
      {
        outputItemId: string;
        unit: string;
        total: number;
        outlets: Map<string, number>;
      }
    >();
    for (const d of dayDemands) {
      const g = grouped.get(d.outputItemId) ?? {
        outputItemId: d.outputItemId,
        unit: d.unit,
        total: 0,
        outlets: new Map<string, number>(),
      };
      g.total = round2(g.total + d.requestedQty);
      g.outlets.set(d.outlet, round2((g.outlets.get(d.outlet) ?? 0) + d.requestedQty));
      grouped.set(d.outputItemId, g);
    }
    return Array.from(grouped.values()).map((g) => {
      const recipe = recipes.find((r) => r.outputItemId === g.outputItemId);
      const approved = recipe ? getApprovedVersion(recipe) : undefined;
      const finished = round2(
        finishedGoods.find((f) => f.itemId === g.outputItemId)?.qty ?? 0
      );
      const semi =
        recipe?.outputType === "Semi-Prepared"
          ? getAvailableSemiPreparedQty(semiPreparedBatches, g.outputItemId)
          : 0;
      return {
        ...g,
        itemName: itemsById[g.outputItemId]?.name ?? recipe?.name ?? g.outputItemId,
        finished,
        semi,
        net: Math.max(0, round2(g.total - finished - semi)),
        recipeMissing: !approved,
        recipeCode: recipe?.code,
      };
    });
  }, [
    dayDemands,
    recipes,
    itemsById,
    finishedGoods,
    semiPreparedBatches,
  ]);

  const dailyPlans = productionPlans.filter(
    (p) => isDailySource(p.sourceType) && p.planDate === planDate
  );
  const specialPlans = productionPlans.filter((p) => isEventSource(p.sourceType));
  const activeOrders = orders.filter(
    (o) => o.status === "Submitted" || o.status === "Confirmed"
  );
  const linkedOrders = orders.filter(
    (o) =>
      o.productionPlanId ||
      o.status === "Planned" ||
      o.status === "In Kitchen" ||
      o.status === "Completed"
  );

  const recipeMissingCount = dailyRows.filter((r) => r.recipeMissing).length;
  const outletsCount = new Set(dayDemands.map((d) => d.outlet)).size;
  const summaryPlans = productionPlans.filter(
    (p) =>
      isEventSource(p.sourceType) ||
      (isDailySource(p.sourceType) && p.planDate === planDate)
  );
  const summaryLines = summaryPlans.flatMap((p) =>
    p.outputLines.filter((l) => l.netQty > 0).map((line) => ({ plan: p, line }))
  );
  const verifiedItemCount = summaryLines.filter(({ plan: p }) =>
    ["Stock Verified", "Batches Created", "Completed"].includes(p.status)
  ).length;
  const summaryReservingPlans = productionPlans.filter((p) =>
    p.ingredients.some((ing) => ing.allocatedQty > 0.001)
  );
  const liveShortage = (
    ing: (typeof productionPlans)[number]["ingredients"][number],
    planId: string
  ) => {
    const si = stockItems.find((x) => x.itemId === ing.itemId);
    const storeAvail = si ? si.storeStock : itemsById[ing.itemId]?.stock ?? 0;
    const semiAvail = ing.isSemiPrepared
      ? getAvailableSemiPreparedQty(semiPreparedBatches, ing.itemId)
      : 0;
    const reserved = round2(
      summaryReservingPlans
        .filter((p) => p.id !== planId)
        .flatMap((p) => p.ingredients)
        .filter((r) => r.itemId === ing.itemId)
        .reduce((sum, r) => sum + r.allocatedQty, 0)
    );
    const freeAvail = Math.max(0, round2(storeAvail + semiAvail - reserved));
    const covered = Math.max(ing.allocatedQty, freeAvail);
    return Math.max(0, round2(ing.requiredQty - covered));
  };
  const shortageItemCount = summaryLines.filter(({ plan: p, line }) =>
    p.ingredients.some(
      (ing) => liveShortage(ing, p.id) > 0 && ing.usedBy.includes(line.itemName)
    )
  ).length;
  const pendingPrCount = summaryPlans.filter((p) => {
    if (!p.purchaseRequestCode) return false;
    const req = purchaseRequests.find((r) => r.code === p.purchaseRequestCode);
    return !req || !["Completed", "Delivered", "Cancelled", "Rejected"].includes(req.status);
  }).length;
  const readyForKitchen = summaryPlans.filter((p) => p.status === "Stock Verified").length;
  const overallStatus =
    summaryPlans.length === 0
      ? "No production plans"
      : shortageItemCount > 0 || pendingPrCount > 0
      ? "Replenishment required"
      : summaryPlans.some(
          (p) =>
            p.status === "Pending Stock Verification" || p.status === "Shortage Flagged"
        )
      ? "Verification in progress"
      : "Ready for kitchen";

  const handleGenerateDaily = () => {
    const res = createProductionPlan(
      { planDate, sourceType: "Daily Demand" },
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Could not generate plan." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Production plan ${res.code} generated from consolidated outlet demand.`,
    });
  };

  const handleSubmitDemand = (e: React.FormEvent) => {
    e.preventDefault();
    const recipe = recipes.find((r) => r.id === demandRecipeId);
    const approved = recipe ? getApprovedVersion(recipe) : undefined;
    if (!recipe) {
      setFeedback({ type: "error", message: "Select a menu item." });
      return;
    }
    const qty = Number(demandQty);
    if (!(qty > 0)) {
      setFeedback({ type: "error", message: "Demand quantity must be greater than zero." });
      return;
    }
    upsertOutletDemand({
      date: planDate,
      outlet: demandOutlet,
      outputItemId: recipe.outputItemId,
      requestedQty: qty,
      unit: approved?.outputUnit ?? "NOS",
      updatedBy: "Daily Outlet Demand",
    });
    setDemandOpen(false);
    setFeedback({
      type: "success",
      message: `${demandOutlet} demand for ${recipe.name} saved for ${planDate}.`,
    });
  };

  const handleApproveAndPlan = (order: CustomerOrder) => {
    const planDateForOrder =
      order.eventDate || order.requiredBy.slice(0, 10) || planDate;
    const groups = new Map<MealPeriod | "all", CustomerOrder["items"]>();
    for (const item of order.items) {
      const key = item.mealPeriod ?? "all";
      groups.set(key, [...(groups.get(key) ?? []), item]);
    }

    const created: { id: string; code: string }[] = [];
    for (const [meal, items] of Array.from(groups.entries())) {
      const res = createProductionPlan(
        {
          planDate: planDateForOrder,
          sourceType: "EVENT_PRODUCTION",
          mealPeriod: meal === "all" ? undefined : meal,
          orderRefs: [
            {
              orderId: order.id,
              orderNumber: order.orderNumber,
              outlet: order.outlet,
              requiredBy: order.requiredBy,
              items: items.map((i) => ({
                itemId: i.itemId,
                qty: i.qty,
                unit: i.unit,
                mealPeriod: i.mealPeriod,
              })),
            },
          ],
        },
        role
      );
      if (!res.ok) {
        setFeedback({
          type: "error",
          message:
            created.length > 0
              ? `Created ${created.map((p) => p.code).join(", ")}, but ${meal} plan failed: ${res.error}`
              : res.error ?? "Could not create plan.",
        });
        return;
      }
      created.push({ id: res.id!, code: res.code! });
    }

    if (created.length === 0) {
      setFeedback({ type: "error", message: "No event menu items to plan." });
      return;
    }

    confirmOrder(order.id, role);
    linkOrderToProductionPlan(order.id, created[0].id, created[0].code, role);
    setFeedback({
      type: "success",
      message: `${order.orderNumber} approved — event production plan(s) ${created
        .map((p) => p.code)
        .join(", ")} linked to the order.`,
    });
  };

  const handleResolveMaterial = (
    requestId: string,
    action: "issue" | "transfer" | "purchase" | "fulfill_purchase",
    sourceOutlet?: "Outlet A" | "Outlet B"
  ) => {
    const res = resolveProductionMaterialRequest(
      requestId,
      action,
      { sourceOutlet },
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Could not resolve request." });
      return;
    }
    setFeedback({
      type: "success",
      message:
        action === "issue"
          ? `Material issued to kitchen (${res.code}). Chef can resume the batch.`
          : action === "transfer"
          ? `Stock transferred from ${sourceOutlet} (${res.code}). Chef can resume the batch.`
          : action === "purchase"
          ? `Urgent purchase ${res.code} raised.`
          : `Urgent purchase received into store (${res.code}). Chef can resume the batch.`,
    });
  };

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewOrder || !reviewMode) return;
    const res =
      reviewMode === "modify"
        ? requestOrderModification(reviewOrder.id, reviewReason, role)
        : rejectCustomerOrder(reviewOrder.id, reviewReason, role);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Action failed." });
      return;
    }
    setFeedback({
      type: "success",
      message:
        reviewMode === "modify"
          ? `${reviewOrder.orderNumber} returned to Manager/Cashier for changes.`
          : `${reviewOrder.orderNumber} rejected.`,
    });
    setReviewOrder(null);
    setReviewMode(null);
    setReviewReason("");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-2xl font-semibold text-slate-900">
            Production Planning
          </h2>
          <p className="text-sm text-slate-500">
            One shared production engine. Daily quantities come from recorded sales and an
            AI-assisted forecast; event quantities come from confirmed event orders. Net
            Production = Demand − Finished/Semi-Prepared stock.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={planDate}
            onChange={(e) => setPlanDate(e.target.value)}
            className="w-44"
          />
        </div>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <Card>
        <CardContent className="flex flex-col gap-3 p-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wide text-slate-500">
              <ClipboardList className="h-3.5 w-3.5" /> R5 Verification Summary
            </span>
            <span className="text-slate-600">
              Menu items <strong>{summaryLines.length}</strong>
            </span>
            <span className="text-slate-600">
              Verified <strong>{verifiedItemCount}</strong>
            </span>
            <span className={shortageItemCount > 0 ? "text-red-600" : "text-slate-600"}>
              Shortages <strong>{shortageItemCount}</strong>
            </span>
            <span className="text-slate-600">
              Pending PRs <strong>{pendingPrCount}</strong>
            </span>
            <span className="text-slate-600">
              Ready for kitchen <strong>{readyForKitchen}</strong>
            </span>
          </div>
          <Badge
            variant={
              overallStatus === "Ready for kitchen"
                ? "success"
                : overallStatus === "Replenishment required"
                ? "destructive"
                : "outline"
            }
            className="w-fit gap-1"
          >
            {overallStatus === "Ready for kitchen" ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : overallStatus === "Replenishment required" ? (
              <AlertTriangle className="h-3 w-3" />
            ) : (
              <CalendarClock className="h-3 w-3" />
            )}
            {overallStatus}
          </Badge>
        </CardContent>
      </Card>

      <Tabs defaultValue="daily" className="space-y-4">
        <TabsList>
          <TabsTrigger value="daily" className="gap-1.5">
            <CalendarClock className="h-3.5 w-3.5" /> Daily Production
          </TabsTrigger>
          <TabsTrigger value="special" className="gap-1.5">
            <ChefHat className="h-3.5 w-3.5" /> Event Production
          </TabsTrigger>
        </TabsList>

        <TabsContent value="daily" className="space-y-5">
          <DailyForecastPanel planDate={planDate} onFeedback={setFeedback} />

          <div className="space-y-4">
            <h3 className="font-heading text-lg font-semibold text-slate-900">
              Daily Production Plans ({dailyPlans.length})
            </h3>
            {dailyPlans.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-sm text-slate-500">
                  Generate a daily plan to calculate net production and ingredient requirements.
                </CardContent>
              </Card>
            ) : (
              dailyPlans.map((plan) => <ProductionPlanCard key={plan.id} plan={plan} />)
            )}
          </div>
        </TabsContent>

        <TabsContent value="special" className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ClipboardList className="h-4 w-4 text-primary" /> Customer & Event Orders
              </CardTitle>
              <CardDescription>
                Manager/Cashier table and event orders arrive here for Admin review. Approved event
                orders are split into meal-specific production plans, each linked to the original
                order ID.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                    <th className="pb-3 font-medium">Order</th>
                    <th className="pb-3 font-medium">Customer / Event</th>
                    <th className="pb-3 font-medium">Outlet</th>
                    <th className="pb-3 font-medium">Items</th>
                    <th className="pb-3 font-medium">Required By</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 text-right font-medium">Admin Review</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ...activeOrders,
                    ...linkedOrders.filter(
                      (o) =>
                        !activeOrders.some((a) => a.id === o.id) &&
                        (o.productionPlanId || o.status === "Planned")
                    ),
                  ].map((order) => {
                    const orderPlans = productionPlans.filter((p) =>
                      p.sourceRefIds.includes(order.id)
                    );
                    const isPending =
                      order.status === "Submitted" || order.status === "Confirmed";
                    return (
                      <tr key={order.id} className="border-b border-slate-50">
                        <td className="py-3 font-mono text-xs font-semibold text-primary">
                          {order.orderNumber}
                        </td>
                        <td className="py-3">
                          <p className="font-medium text-slate-900">{order.customerOrTable}</p>
                          <p className="text-xs text-slate-500">
                            {order.priority} priority
                            {order.orderType === "Event"
                              ? ` · ${order.guestCount ?? 0} guests${
                                  order.eventDate ? ` · ${order.eventDate}` : ""
                                }`
                              : ""}
                          </p>
                        </td>
                        <td className="py-3 text-slate-600">{order.outlet}</td>
                        <td className="py-3 text-xs text-slate-600">
                          {order.items
                            .map(
                              (i) =>
                                `${i.mealPeriod ? `${i.mealPeriod}: ` : ""}${
                                  itemsById[i.itemId]?.name ?? i.itemId
                                } × ${i.qty} ${i.unit}`
                            )
                            .join(", ")}
                        </td>
                        <td className="py-3 text-slate-600">{order.requiredBy}</td>
                        <td className="py-3">
                          <Badge variant="outline">{order.status}</Badge>
                          {orderPlans.length > 0 && (
                            <span className="mt-1 block font-mono text-[11px] text-primary">
                              {orderPlans
                                .map(
                                  (p) =>
                                    `${p.planNumber}${p.mealPeriod ? ` (${p.mealPeriod})` : ""}`
                                )
                                .join(", ")}
                            </span>
                          )}
                        </td>
                        <td className="py-3">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {isPending && (
                              <>
                                <Button
                                  size="sm"
                                  className="gap-1"
                                  disabled={!canPlan}
                                  onClick={() => handleApproveAndPlan(order)}
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Plan
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="gap-1"
                                  disabled={!canPlan}
                                  onClick={() => {
                                    setReviewOrder(order);
                                    setReviewMode("modify");
                                    setReviewReason("");
                                  }}
                                >
                                  <PencilLine className="h-3.5 w-3.5" /> Changes
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  className="gap-1"
                                  disabled={!canPlan}
                                  onClick={() => {
                                    setReviewOrder(order);
                                    setReviewMode("reject");
                                    setReviewReason("");
                                  }}
                                >
                                  <XCircle className="h-3.5 w-3.5" /> Reject
                                </Button>
                              </>
                            )}
                            {!isPending && orderPlans.length > 0 && (
                              <span className="text-xs text-slate-500">
                                {orderPlans.length} plan(s) linked
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {activeOrders.length === 0 && linkedOrders.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No customer orders awaiting production review.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <h3 className="font-heading text-lg font-semibold text-slate-900">
              Order-Based Production Plans ({specialPlans.length})
            </h3>
            {specialPlans.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-sm text-slate-500">
                  Approve a customer order above to create an order-linked production plan.
                </CardContent>
              </Card>
            ) : (
              specialPlans.map((plan) => (
                <ProductionPlanCard key={plan.id} plan={plan} />
              ))
            )}
          </div>
        </TabsContent>
      </Tabs>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PackageCheck className="h-4 w-4 text-primary" /> Production Material Requests (
            {materialRequests.filter((r) => r.status !== "Fulfilled").length} open)
          </CardTitle>
          <CardDescription>
            Chef-raised urgent requests for production batches. Resolve by issuing from Main Store,
            transferring from an outlet, or raising an urgent purchase.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-2.5 font-medium">Request</th>
                <th className="pb-2.5 font-medium">Batch / Plan</th>
                <th className="pb-2.5 font-medium">Ingredient</th>
                <th className="pb-2.5 font-medium">Required / Available</th>
                <th className="pb-2.5 font-medium">Shortage</th>
                <th className="pb-2.5 font-medium">Status</th>
                <th className="pb-2.5 text-right font-medium">Store Action</th>
              </tr>
            </thead>
            <tbody>
              {materialRequests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-xs text-slate-400">
                    No production material requests raised.
                  </td>
                </tr>
              ) : (
                materialRequests.map((r) => (
                  <tr key={r.id} className="border-b border-slate-50">
                    <td className="py-2.5 font-mono text-xs font-semibold text-primary">
                      {r.requestNumber}
                    </td>
                    <td className="py-2.5 text-xs">
                      {r.batchNumber}
                      <span className="mt-0.5 block text-[11px] text-slate-500">
                        {r.productionPlanNumber ?? "Manual batch"}
                      </span>
                    </td>
                    <td className="py-2.5">{itemsById[r.itemId]?.name ?? r.itemId}</td>
                    <td className="py-2.5 text-xs">
                      {r.requiredQty} / {r.availableQty} {r.unit}
                    </td>
                    <td className="py-2.5 font-medium text-red-600">
                      {r.shortageQty} {r.unit}
                    </td>
                    <td className="py-2.5">
                      <Badge variant={r.status === "Fulfilled" ? "success" : "outline"}>
                        {r.status}
                      </Badge>
                      {r.linkedPrCode && (
                        <span className="mt-0.5 block font-mono text-[11px] text-slate-500">
                          {r.linkedPrCode}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5">
                      <div className="flex flex-wrap justify-end gap-1">
                        {canVerify && r.status === "Pending Store Manager" && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleResolveMaterial(r.id, "issue")}
                            >
                              Issue
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1"
                              onClick={() => handleResolveMaterial(r.id, "transfer", "Outlet A")}
                            >
                              <Truck className="h-3 w-3" /> A
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1"
                              onClick={() => handleResolveMaterial(r.id, "transfer", "Outlet B")}
                            >
                              <Truck className="h-3 w-3" /> B
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => handleResolveMaterial(r.id, "purchase")}
                            >
                              Purchase
                            </Button>
                          </>
                        )}
                        {canVerify && r.status === "Purchase Requested" && (
                          <Button
                            size="sm"
                            onClick={() => handleResolveMaterial(r.id, "fulfill_purchase")}
                          >
                            Receive & Release
                          </Button>
                        )}
                        {r.status === "Issued from Store" ||
                        r.status === "Transferred from Outlet" ||
                        r.status === "Fulfilled" ? (
                          <span className="text-[11px] text-slate-500">
                            Chef can resume batch
                          </span>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Daily demand dialog */}
      <Dialog open={demandOpen} onOpenChange={setDemandOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit / Update Outlet Demand</DialogTitle>
            <DialogDescription>
              Saving again for the same outlet and menu item updates that demand line.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitDemand} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Outlet</Label>
              <select
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                value={demandOutlet}
                onChange={(e) => setDemandOutlet(e.target.value as ProductionOutlet)}
              >
                {PRODUCTION_OUTLETS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Menu Item</Label>
              <select
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                value={demandRecipeId}
                onChange={(e) => setDemandRecipeId(e.target.value)}
              >
                {recipes.map((r) => {
                  const approved = getApprovedVersion(r);
                  return (
                    <option key={r.id} value={r.id}>
                      {r.name} {approved ? `(v${approved.versionNumber})` : "(no approved recipe)"}
                    </option>
                  );
                })}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Required Quantity</Label>
              <Input
                type="number"
                min="0.1"
                step="0.1"
                value={demandQty}
                onChange={(e) => setDemandQty(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDemandOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Demand</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Order review dialog */}
      <Dialog
        open={Boolean(reviewOrder && reviewMode)}
        onOpenChange={(o) => {
          if (!o) {
            setReviewOrder(null);
            setReviewMode(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reviewMode === "modify" ? "Request Order Changes" : "Reject Order"} ·{" "}
              {reviewOrder?.orderNumber}
            </DialogTitle>
            <DialogDescription>
              {reviewMode === "modify"
                ? "The order returns to Manager/Cashier with your instructions."
                : "The order is cancelled and the requester is notified."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReviewSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Reason / Instructions</Label>
              <Input
                value={reviewReason}
                onChange={(e) => setReviewReason(e.target.value)}
                placeholder="e.g. Reduce quantity to 400 covers and confirm delivery time"
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setReviewOrder(null);
                  setReviewMode(null);
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant={reviewMode === "reject" ? "destructive" : "default"}
              >
                {reviewMode === "modify" ? "Send for Changes" : "Reject Order"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
