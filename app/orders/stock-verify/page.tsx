"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  PackageSearch,
  ShoppingCart,
} from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { useOrderPlanningStore } from "@/store/useOrderPlanningStore";
import { canPerform } from "@/lib/permissions";
import { round2 } from "@/lib/procurement-utils";
import {
  formatDateTime,
  formatQty,
  orderBadgeVariant,
  planBadgeVariant,
} from "@/lib/order-planning-utils";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function StoreStockVerificationPage() {
  const { itemsById, role } = useCatalogueStore();
  const stockItems = useStockStore((s) => s.stockItems);
  const {
    plans,
    orders,
    verifyAndAllocatePlan,
    initiatePlanReplenishment,
    getReservedQtyForItem,
  } = useOrderPlanningStore();

  const canVerify = canPerform(role, "order.verifyStock");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [storeNotes, setStoreNotes] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const inbox = plans.filter(
    (p) => p.status === "Pending Stock Verification" || p.status === "Shortage Flagged"
  );
  const active = plans.find((p) => p.id === selectedId) ?? inbox[0] ?? plans[0];

  const preview = useMemo(() => {
    if (!active) return [];
    return active.requirements.map((req) => {
      const si = stockItems.find((x) => x.itemId === req.itemId);
      const store = si?.storeStock ?? itemsById[req.itemId]?.stock ?? 0;
      const reserved = getReservedQtyForItem(req.itemId, active.id);
      const free = Math.max(0, round2(store - reserved));
      const allocated = Math.min(req.requiredQty, free);
      return {
        ...req,
        storeAvail: store,
        freeAvail: free,
        outlets: [
          { name: "Outlet A" as const, qty: si?.outletStock["Outlet A"] ?? 0 },
          { name: "Outlet B" as const, qty: si?.outletStock["Outlet B"] ?? 0 },
        ],
        previewAllocated: round2(allocated),
        previewShortage: round2(Math.max(0, req.requiredQty - allocated)),
      };
    });
  }, [active, stockItems, itemsById, getReservedQtyForItem]);

  const previewShortage = preview.some((r) => r.previewShortage > 0);

  const handleVerify = (forwardDespiteShortage: boolean) => {
    if (!active) return;
    const res = verifyAndAllocatePlan(
      active.id,
      storeNotes,
      forwardDespiteShortage,
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Verification failed." });
      return;
    }
    setFeedback({
      type: "success",
      message: forwardDespiteShortage || !previewShortage
        ? `${active.planNumber} verified and forwarded to Chef with allocated quantities.`
        : `${active.planNumber} verified. Shortages are flagged — forward it or raise replenishment.`,
    });
    setStoreNotes("");
  };

  const handleReplenish = () => {
    if (!active) return;
    const res = initiatePlanReplenishment(active.id, role);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Could not raise replenishment." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Urgent purchase request ${res.code} raised for ${active.planNumber} shortages and forwarded to Purchase Manager.`,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-heading text-2xl font-semibold text-slate-900">
          Store Stock Verification & Allocation
        </h2>
        <p className="text-sm text-slate-500">
          Verify Admin order plans against Main Store stock, allocate available quantities, and
          forward the verified requirements to the Chef.
        </p>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Awaiting Verification", value: inbox.filter((p) => p.status === "Pending Stock Verification").length },
          { label: "Shortage Flagged", value: plans.filter((p) => p.status === "Shortage Flagged").length },
          { label: "With Chef", value: plans.filter((p) => p.status === "Assigned to Chef" || p.status === "Accepted" || p.status === "Preparing").length },
          { label: "Completed Plans", value: plans.filter((p) => p.status === "Completed").length },
        ].map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="p-4">
              <p className="text-xs text-slate-500">{kpi.label}</p>
              <p className="mt-1 font-heading text-2xl font-semibold text-slate-900">{kpi.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardCheck className="h-4 w-4 text-primary" /> Assigned Order Plans ({inbox.length})
          </CardTitle>
          <CardDescription>
            Plans assigned by Admin. Select one to verify quantities against live store stock.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Plan #</th>
                <th className="pb-3 font-medium">Orders</th>
                <th className="pb-3 font-medium">Materials</th>
                <th className="pb-3 font-medium">Required By</th>
                <th className="pb-3 font-medium">Priority</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {inbox.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No plans awaiting verification. New Admin plans will appear here.
                  </td>
                </tr>
              ) : (
                inbox.map((p) => (
                  <tr
                    key={p.id}
                    className={`border-b border-slate-50 ${active?.id === p.id ? "bg-primary/5" : ""}`}
                  >
                    <td className="py-3 font-mono text-xs font-semibold text-primary">{p.planNumber}</td>
                    <td className="py-3 text-xs font-medium">{p.orderNumbers.join(", ")}</td>
                    <td className="py-3 text-xs text-slate-600">{p.requirements.length} items</td>
                    <td className="py-3 text-xs text-slate-600">{p.requiredBy}</td>
                    <td className="py-3">
                      <Badge variant={p.priority === "Urgent" ? "destructive" : "secondary"}>
                        {p.priority}
                      </Badge>
                    </td>
                    <td className="py-3">
                      <Badge variant={planBadgeVariant(p.status)}>{p.status}</Badge>
                    </td>
                    <td className="py-3 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1"
                        onClick={() => {
                          setSelectedId(p.id);
                          setStoreNotes(p.storeNotes ?? "");
                        }}
                      >
                        Review <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {active && (
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                  <PackageSearch className="h-4 w-4 text-primary" />
                  {active.planNumber} · Verify & Allocate
                  <Badge variant={planBadgeVariant(active.status)}>{active.status}</Badge>
                </CardTitle>
                <CardDescription>
                  {active.orderNumbers.join(", ")} · Due {active.requiredBy} · Raised by {active.createdBy}
                  {active.adminNotes ? ` · ${active.adminNotes}` : ""}
                </CardDescription>
              </div>
              <Badge variant={active.priority === "Urgent" ? "destructive" : "secondary"}>
                {active.priority}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-left text-slate-500">
                  <tr>
                    <th className="p-2.5 font-medium">Ingredient</th>
                    <th className="p-2.5 font-medium">Required</th>
                    <th className="p-2.5 font-medium">Main Store</th>
                    <th className="p-2.5 font-medium">Reserved</th>
                    <th className="p-2.5 font-medium">Allocatable</th>
                    <th className="p-2.5 font-medium">Allocation</th>
                    <th className="p-2.5 font-medium">Shortage</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((req) => (
                    <tr key={req.id} className="border-t border-slate-100">
                      <td className="p-2.5">
                        <p className="font-medium text-slate-900">
                          {itemsById[req.itemId]?.name ?? req.itemId}
                        </p>
                        <p className="text-slate-400">
                          {itemsById[req.itemId]?.sku ?? "—"} · {req.unit}
                        </p>
                      </td>
                      <td className="p-2.5 font-medium">
                        {formatQty(req.requiredQty)} {req.unit}
                      </td>
                      <td className="p-2.5 text-slate-600">
                        {formatQty(req.storeAvail)} {req.unit}
                        <p className="text-[10px] text-slate-400">
                          A {formatQty(req.outlets[0].qty)} · B {formatQty(req.outlets[1].qty)}
                        </p>
                      </td>
                      <td className="p-2.5 text-slate-600">
                        {formatQty(round2(req.storeAvail - req.freeAvail))}
                      </td>
                      <td className="p-2.5 text-slate-600">{formatQty(req.freeAvail)}</td>
                      <td className="p-2.5 font-medium text-emerald-700">
                        {formatQty(req.previewAllocated)} {req.unit}
                      </td>
                      <td className="p-2.5">
                        {req.previewShortage > 0 ? (
                          <span className="font-semibold text-rose-600">
                            {formatQty(req.previewShortage)} {req.unit}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" /> Covered
                          </span>
                        )}
                        <p className="text-[10px] text-slate-400">
                          After: {formatQty(Math.max(0, req.storeAvail - req.previewAllocated))}{" "}
                          {req.unit}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {active.status === "Shortage Flagged" && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  Shortages are flagged on {active.planNumber}. Forward the plan so the Chef can
                  raise urgent requests, or raise an urgent purchase request for the shortfall.
                </p>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <Input
                placeholder="Store note for Kitchen (e.g. only 6 kg available, remainder requisitioned)"
                value={storeNotes}
                onChange={(e) => setStoreNotes(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                {active.status === "Pending Stock Verification" && (
                  <Button
                    className="gap-1.5"
                    disabled={!canVerify}
                    onClick={() => handleVerify(false)}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {previewShortage ? "Verify Plan" : "Verify & Forward to Chef"}
                  </Button>
                )}
                {active.status === "Shortage Flagged" && (
                  <Button
                    className="gap-1.5"
                    disabled={!canVerify}
                    onClick={() => handleVerify(true)}
                  >
                    <ArrowRight className="h-4 w-4" /> Forward to Chef
                  </Button>
                )}
                {active.status === "Shortage Flagged" && (
                  <Button
                    variant="outline"
                    className="gap-1.5"
                    disabled={!canVerify}
                    onClick={handleReplenish}
                  >
                    <ShoppingCart className="h-4 w-4" /> Raise Urgent Purchase
                  </Button>
                )}
              </div>
            </div>

            {active.storeNotes && (
              <p className="text-xs text-slate-500">
                Store note: <span className="text-slate-700">{active.storeNotes}</span>
              </p>
            )}

            {active.status !== "Pending Stock Verification" && (
              <div className="space-y-2 text-xs">
                <p className="font-medium text-slate-700">Verified lines</p>
                {active.requirements.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-1.5"
                  >
                    <span className="font-medium text-slate-800">
                      {itemsById[r.itemId]?.name ?? r.itemId}
                    </span>
                    <span className="text-slate-500">
                      Required {formatQty(r.requiredQty)} · Allocated{" "}
                      <span className="font-semibold text-emerald-700">
                        {formatQty(r.allocatedQty)}
                      </span>{" "}
                      · Shortage{" "}
                      <span className={r.shortageQty > 0 ? "font-semibold text-rose-600" : ""}>
                        {formatQty(r.shortageQty)}
                      </span>{" "}
                      {r.unit}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Orders Covered by Plans</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Order #</th>
                <th className="pb-3 font-medium">Customer / Outlet</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 font-medium">Plan</th>
                <th className="pb-3 font-medium">Submitted</th>
              </tr>
            </thead>
            <tbody>
              {orders.filter((o) => o.planId).length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    Orders appear here once Admin consolidates them into plans.
                  </td>
                </tr>
              ) : (
                orders
                  .filter((o) => o.planId)
                  .map((o) => (
                    <tr key={o.id} className="border-b border-slate-50">
                      <td className="py-2.5 font-mono text-xs font-semibold text-primary">
                        {o.orderNumber}
                      </td>
                      <td className="py-2.5 text-xs">
                        {o.customerOrTable}
                        <span className="text-slate-400"> · {o.outlet}</span>
                      </td>
                      <td className="py-2.5">
                        <Badge variant={orderBadgeVariant(o.status)}>{o.status}</Badge>
                      </td>
                      <td className="py-2.5 font-mono text-xs text-slate-600">
                        {plans.find((p) => p.id === o.planId)?.planNumber ?? "—"}
                      </td>
                      <td className="py-2.5 text-xs text-slate-500">
                        {formatDateTime(o.createdAt)}
                      </td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
