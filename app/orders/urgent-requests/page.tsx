"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  PackageCheck,
  Send,
  ShoppingCart,
  Warehouse,
} from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { useOrderPlanningStore } from "@/store/useOrderPlanningStore";
import { canPerform } from "@/lib/permissions";
import { round2 } from "@/lib/procurement-utils";
import {
  formatDateTime,
  formatQty,
  stockLocations,
  urgentBadgeVariant,
} from "@/lib/order-planning-utils";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { StockOutlet } from "@/types/stock";

export default function UrgentReplenishmentPage() {
  const { itemsById, role } = useCatalogueStore();
  const stockItems = useStockStore((s) => s.stockItems);
  const { urgentRequests, plans, resolveUrgentRequest } = useOrderPlanningStore();

  const canResolve = canPerform(role, "order.urgentReplenish");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sourceOutlet, setSourceOutlet] = useState<StockOutlet>("Outlet A");
  const [notes, setNotes] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const open = urgentRequests.filter(
    (u) => u.status === "Pending Store Manager" || u.status === "Purchase Requested"
  );
  const resolved = urgentRequests.filter((u) => !open.includes(u));
  const active = urgentRequests.find((u) => u.id === selectedId) ?? open[0];

  const activeStock = active ? stockItems.find((s) => s.itemId === active.itemId) : undefined;
  const locations = stockLocations(activeStock).map((loc) =>
    loc.location === "Main Store" && !activeStock && active
      ? { ...loc, qty: itemsById[active.itemId]?.stock ?? 0 }
      : loc
  );

  const run = (
    action: "transfer" | "issue" | "purchase" | "fulfill_purchase",
    successMessage: string
  ) => {
    if (!active) return;
    const res = resolveUrgentRequest(
      active.id,
      action,
      { sourceOutlet, notes },
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Could not resolve request." });
      return;
    }
    setFeedback({
      type: "success",
      message: res.code ? `${successMessage} (${res.code})` : successMessage,
    });
    setNotes("");
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-heading text-2xl font-semibold text-slate-900">
          Urgent Replenishment
        </h2>
        <p className="text-sm text-slate-500">
          Review Chef urgent stock requests, transfer stock from other stores, issue from the Main
          Store, or raise an urgent purchase request for the Purchase Manager.
        </p>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Open Requests", value: open.length },
          { label: "Awaiting Purchase", value: urgentRequests.filter((u) => u.status === "Purchase Requested").length },
          { label: "Issued / Transferred", value: urgentRequests.filter((u) => u.status === "Issued from Store" || u.status === "Transferred from Other Store").length },
          { label: "Fulfilled", value: urgentRequests.filter((u) => u.status === "Fulfilled").length },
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
            <AlertTriangle className="h-4 w-4 text-primary" /> Chef Requests ({open.length})
          </CardTitle>
          <CardDescription>
            Requests raised when an order plan is missing essential ingredients.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Request #</th>
                <th className="pb-3 font-medium">Plan</th>
                <th className="pb-3 font-medium">Ingredient</th>
                <th className="pb-3 font-medium">Shortage</th>
                <th className="pb-3 font-medium">Urgency</th>
                <th className="pb-3 font-medium">Requested By</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {open.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No open urgent requests. Chef requests appear here instantly.
                  </td>
                </tr>
              ) : (
                open.map((u) => (
                  <tr
                    key={u.id}
                    className={`border-b border-slate-50 ${active?.id === u.id ? "bg-primary/5" : ""}`}
                  >
                    <td className="py-3 font-mono text-xs font-semibold text-primary">
                      {u.requestNumber}
                    </td>
                    <td className="py-3 font-mono text-xs text-slate-600">{u.planNumber}</td>
                    <td className="py-3 text-xs">
                      <p className="font-medium text-slate-900">
                        {itemsById[u.itemId]?.name ?? u.itemId}
                      </p>
                      <p className="text-slate-400">
                        Need {formatQty(u.requiredQty)} · have {formatQty(u.availableQty)} {u.unit}
                      </p>
                    </td>
                    <td className="py-3 text-xs font-semibold text-rose-600">
                      {formatQty(u.shortageQty)} {u.unit}
                    </td>
                    <td className="py-3">
                      <Badge variant={u.urgencyLevel === "Critical" ? "destructive" : "secondary"}>
                        {u.urgencyLevel}
                      </Badge>
                    </td>
                    <td className="py-3 text-xs text-slate-600">
                      {u.requestedBy}
                      <p className="text-[10px] text-slate-400">{formatDateTime(u.requestedAt)}</p>
                    </td>
                    <td className="py-3">
                      <Badge variant={urgentBadgeVariant(u.status)}>{u.status}</Badge>
                    </td>
                    <td className="py-3 text-right">
                      <Button size="sm" variant="outline" onClick={() => setSelectedId(u.id)}>
                        Review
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
                  <PackageCheck className="h-4 w-4 text-primary" /> {active.requestNumber}
                  <Badge variant={urgentBadgeVariant(active.status)}>{active.status}</Badge>
                </CardTitle>
                <CardDescription>
                  {itemsById[active.itemId]?.name ?? active.itemId} · Plan{" "}
                  <Link href="/orders/kitchen" className="font-mono text-primary hover:underline">
                    {active.planNumber}
                  </Link>{" "}
                  · Raised by {active.requestedBy} · {formatDateTime(active.requestedAt)}
                </CardDescription>
              </div>
              <Badge variant={active.urgencyLevel === "Critical" ? "destructive" : "secondary"}>
                {active.urgencyLevel}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
                <p className="text-[11px] uppercase tracking-wide text-slate-400">Required</p>
                <p className="font-heading text-lg font-semibold text-slate-900">
                  {formatQty(active.requiredQty)} {active.unit}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
                <p className="text-[11px] uppercase tracking-wide text-slate-400">Available</p>
                <p className="font-heading text-lg font-semibold text-slate-900">
                  {formatQty(active.availableQty)} {active.unit}
                </p>
              </div>
              <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-3">
                <p className="text-[11px] uppercase tracking-wide text-rose-500">Shortage</p>
                <p className="font-heading text-lg font-semibold text-rose-700">
                  {formatQty(active.shortageQty)} {active.unit}
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-3 text-xs text-slate-700">
              <span className="font-medium">Chef reason:</span> {active.reason}
            </div>

            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <Warehouse className="h-3.5 w-3.5" /> Stock across stores
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {locations.map((loc) => (
                  <div
                    key={loc.location}
                    className={`rounded-lg border p-3 ${
                      loc.location === "Main Store" ? "border-primary/30 bg-primary/5" : "border-slate-200"
                    }`}
                  >
                    <p className="text-[11px] text-slate-500">{loc.location}</p>
                    <p className="font-semibold text-slate-900">
                      {formatQty(loc.qty)} {active.unit}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {loc.qty >= active.shortageQty ? "Can cover shortage" : "Not enough alone"}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {active.linkedPrCode && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <p>
                  Urgent purchase request <strong>{active.linkedPrCode}</strong> forwarded to
                  Purchase Manager.{" "}
                  <Link href="/procurement/requests" className="font-medium underline">
                    Open procurement
                  </Link>
                </p>
                <Button
                  size="sm"
                  className="gap-1"
                  disabled={!canResolve}
                  onClick={() =>
                    run(
                      "fulfill_purchase",
                      "Replenishment received and released to the Chef. Kitchen has been notified."
                    )
                  }
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Mark Received & Release to Chef
                </Button>
              </div>
            )}

            {active.status === "Pending Store Manager" && (
              <div className="space-y-3 rounded-lg border border-slate-200 p-3">
                <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Transfer from store</Label>
                    <Select
                      value={sourceOutlet}
                      onValueChange={(v) => setSourceOutlet(v as StockOutlet)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Outlet A">Outlet A</SelectItem>
                        <SelectItem value="Outlet B">Outlet B</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Resolution note (optional)</Label>
                    <Input
                      placeholder="e.g. transferred from banquet store, balance covered from Main Store"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    className="gap-1.5"
                    disabled={!canResolve}
                    onClick={() =>
                      run(
                        "transfer",
                        `${formatQty(active.shortageQty)} ${active.unit} transferred from ${sourceOutlet} to Main Store; Chef notified.`
                      )
                    }
                  >
                    <ArrowLeftRight className="h-4 w-4" /> Transfer from {sourceOutlet}
                  </Button>
                  <Button
                    variant="outline"
                    className="gap-1.5"
                    disabled={!canResolve}
                    onClick={() =>
                      run(
                        "issue",
                        `${formatQty(active.shortageQty)} ${active.unit} issued from Main Store to Kitchen; Chef notified.`
                      )
                    }
                  >
                    <Send className="h-4 w-4" /> Issue from Main Store
                  </Button>
                  <Button
                    variant="outline"
                    className="gap-1.5"
                    disabled={!canResolve}
                    onClick={() =>
                      run(
                        "purchase",
                        "Urgent purchase request raised and forwarded to the Purchase Manager."
                      )
                    }
                  >
                    <ShoppingCart className="h-4 w-4" /> Raise Urgent Purchase
                  </Button>
                </div>
                <p className="text-[11px] text-slate-400">
                  Transfer moves stock between stores without changing total stock. Issue deducts
                  Main Store stock immediately and posts a ledger entry.
                </p>
              </div>
            )}

            {active.resolutionNotes && (
              <p className="text-xs text-slate-500">
                Resolution: <span className="text-slate-700">{active.resolutionNotes}</span>
                {active.resolvedBy ? ` · ${active.resolvedBy}` : ""}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Resolved Requests ({resolved.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Request #</th>
                <th className="pb-3 font-medium">Plan</th>
                <th className="pb-3 font-medium">Ingredient</th>
                <th className="pb-3 font-medium">Shortage</th>
                <th className="pb-3 font-medium">Resolution</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 font-medium">Resolved</th>
              </tr>
            </thead>
            <tbody>
              {resolved.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Resolved requests will be listed here with full trail.
                  </td>
                </tr>
              ) : (
                resolved.map((u) => (
                  <tr key={u.id} className="border-b border-slate-50">
                    <td className="py-2.5 font-mono text-xs font-semibold text-primary">
                      {u.requestNumber}
                    </td>
                    <td className="py-2.5 font-mono text-xs text-slate-600">{u.planNumber}</td>
                    <td className="py-2.5 text-xs">{itemsById[u.itemId]?.name ?? u.itemId}</td>
                    <td className="py-2.5 text-xs text-slate-600">
                      {formatQty(u.shortageQty)} {u.unit}
                    </td>
                    <td className="py-2.5 text-xs text-slate-600">
                      {u.resolutionNotes ?? "—"}
                      {u.linkedPrCode ? ` · PR ${u.linkedPrCode}` : ""}
                    </td>
                    <td className="py-2.5">
                      <Badge variant={urgentBadgeVariant(u.status)}>{u.status}</Badge>
                    </td>
                    <td className="py-2.5 text-xs text-slate-500">
                      {u.resolvedAt ? formatDateTime(u.resolvedAt) : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Plan Impact</CardTitle>
          <CardDescription>
            Shortfall still open per plan. Plans return to the Chef queue once every line is covered.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {plans.filter((p) => p.status === "Shortage Flagged" || p.status === "On Hold – Stock Shortage").length === 0 ? (
            <p className="py-4 text-center text-slate-400">No plans are currently on hold.</p>
          ) : (
            plans
              .filter((p) => p.status === "Shortage Flagged" || p.status === "On Hold – Stock Shortage")
              .map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2"
                >
                  <div>
                    <span className="font-mono font-semibold text-primary">{p.planNumber}</span>
                    <span className="mx-2 text-slate-600">{p.orderNumbers.join(", ")}</span>
                    <span className="text-slate-500">
                      {p.requirements
                        .filter((r) => r.shortageQty > 0)
                        .map(
                          (r) =>
                            `${itemsById[r.itemId]?.name ?? r.itemId} ${formatQty(round2(r.shortageQty))} ${r.unit}`
                        )
                        .join(" · ") || "Awaiting stock"}
                    </span>
                  </div>
                  <Badge variant="destructive">{p.status}</Badge>
                </div>
              ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
