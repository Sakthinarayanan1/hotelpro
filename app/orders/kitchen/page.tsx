"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChefHat,
  Clock,
  CookingPot,
  Send,
} from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { useOrderPlanningStore } from "@/store/useOrderPlanningStore";
import { canPerform } from "@/lib/permissions";
import {
  formatQty,
  planBadgeVariant,
  urgentBadgeVariant,
} from "@/lib/order-planning-utils";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function ChefKitchenPage() {
  const { itemsById, role } = useCatalogueStore();
  const stockItems = useStockStore((s) => s.stockItems);
  const {
    plans,
    urgentRequests,
    updateChefPlanStatus,
    raiseUrgentStockRequest,
  } = useOrderPlanningStore();

  const canCook = canPerform(role, "order.cook");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [chefNotes, setChefNotes] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const queue = plans.filter((p) =>
    ["Assigned to Chef", "Accepted", "Preparing", "On Hold – Stock Shortage"].includes(p.status)
  );
  const completed = plans.filter((p) => p.status === "Completed");
  const active = plans.find((p) => p.id === selectedId) ?? queue[0];

  const planUrgent = active
    ? urgentRequests.filter((u) => u.planId === active.id)
    : [];

  const [dialogOpen, setDialogOpen] = useState(false);
  const [urgentItemId, setUrgentItemId] = useState("");
  const [requiredQty, setRequiredQty] = useState(1);
  const [availableQty, setAvailableQty] = useState(0);
  const [urgency, setUrgency] = useState<"High" | "Critical">("High");
  const [reason, setReason] = useState("");

  const urgentStock = useMemo(
    () =>
      stockItems.find((s) => s.itemId === urgentItemId)?.storeStock ??
      itemsById[urgentItemId]?.stock ??
      0,
    [stockItems, urgentItemId, itemsById]
  );

  const openUrgentDialog = () => {
    if (!active) return;
    const first = active.requirements.find((r) => r.shortageQty > 0);
    if (!first) {
      setFeedback({
        type: "error",
        message:
          "No ingredient shortage on this plan — every line is fully allocated, so no urgent request is needed.",
      });
      return;
    }
    setUrgentItemId(first.itemId);
    setRequiredQty(first.shortageQty);
    setAvailableQty(0);
    setUrgency(active.priority === "Urgent" ? "Critical" : "High");
    setReason("");
    setDialogOpen(true);
  };

  const handleItemChange = (itemId: string) => {
    setUrgentItemId(itemId);
    const req = active?.requirements.find((r) => r.itemId === itemId);
    setAvailableQty(0);
    setRequiredQty(req?.shortageQty ?? 1);
  };

  const handleStatus = (next: "Accepted" | "Preparing" | "Completed") => {
    if (!active) return;
    const res = updateChefPlanStatus(active.id, next, chefNotes, role);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Could not update plan." });
      return;
    }
    setFeedback({
      type: "success",
      message:
        next === "Accepted"
          ? `${active.planNumber} accepted. Start cooking when ready.`
          : next === "Preparing"
          ? `Cooking started for ${active.planNumber}.`
          : `${active.planNumber} completed. Order status is now visible to Admin, Manager and Cashier.`,
    });
    setChefNotes("");
  };

  const submitUrgent = () => {
    if (!active) return;
    const res = raiseUrgentStockRequest(
      {
        planId: active.id,
        itemId: urgentItemId,
        requiredQty,
        availableQty,
        urgencyLevel: urgency,
        reason,
      },
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Could not raise urgent request." });
      return;
    }
    setDialogOpen(false);
    setFeedback({
      type: "success",
      message: `Urgent request ${res.code} sent to Store Manager. Plan is on hold until stock is arranged.`,
    });
  };

  const shortages = active ? active.requirements.filter((r) => r.shortageQty > 0) : [];
  const openUrgent = planUrgent.filter(
    (u) => u.status === "Pending Store Manager" || u.status === "Purchase Requested"
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-2xl font-semibold text-slate-900">
            Chef Kitchen Processing
          </h2>
          <p className="text-sm text-slate-500">
            Review verified order plans and ingredient allocations, accept the plan, cook, and
            raise urgent stock requests for missing ingredients.
          </p>
        </div>
        <Button className="gap-1.5" disabled={!canCook || !active} onClick={openUrgentDialog}>
          <AlertTriangle className="h-4 w-4" /> Raise Urgent Stock Request
        </Button>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Assigned to Kitchen", value: queue.filter((p) => p.status === "Assigned to Chef").length },
          { label: "Cooking Now", value: queue.filter((p) => p.status === "Preparing").length },
          { label: "On Hold", value: queue.filter((p) => p.status === "On Hold – Stock Shortage").length },
          { label: "Completed", value: completed.length },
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
            <ChefHat className="h-4 w-4 text-primary" /> Kitchen Queue ({queue.length})
          </CardTitle>
          <CardDescription>
            Plans forwarded by the Store Manager after stock verification.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Plan #</th>
                <th className="pb-3 font-medium">Orders</th>
                <th className="pb-3 font-medium">Required By</th>
                <th className="pb-3 font-medium">Priority</th>
                <th className="pb-3 font-medium">Shortages</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {queue.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No plans in the kitchen queue. Store Manager forwards verified plans here.
                  </td>
                </tr>
              ) : (
                queue.map((p) => {
                  const short = p.requirements.filter((r) => r.shortageQty > 0).length;
                  return (
                    <tr
                      key={p.id}
                      className={`border-b border-slate-50 ${active?.id === p.id ? "bg-primary/5" : ""}`}
                    >
                      <td className="py-3 font-mono text-xs font-semibold text-primary">
                        {p.planNumber}
                      </td>
                      <td className="py-3 text-xs font-medium">{p.orderNumbers.join(", ")}</td>
                      <td className="py-3 text-xs text-slate-600">{p.requiredBy}</td>
                      <td className="py-3">
                        <Badge variant={p.priority === "Urgent" ? "destructive" : "secondary"}>
                          {p.priority}
                        </Badge>
                      </td>
                      <td className="py-3 text-xs">
                        {short > 0 ? (
                          <span className="font-semibold text-rose-600">{short} short</span>
                        ) : (
                          <span className="text-emerald-700">None</span>
                        )}
                      </td>
                      <td className="py-3">
                        <Badge variant={planBadgeVariant(p.status)}>{p.status}</Badge>
                      </td>
                      <td className="py-3 text-right">
                        <Button size="sm" variant="outline" onClick={() => setSelectedId(p.id)}>
                          Open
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

      {active && (
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                  <CookingPot className="h-4 w-4 text-primary" /> {active.planNumber}
                  <Badge variant={planBadgeVariant(active.status)}>{active.status}</Badge>
                </CardTitle>
                <CardDescription>
                  {active.orderNumbers.join(", ")} · Due {active.requiredBy}
                  {active.storeNotes ? ` · Store: ${active.storeNotes}` : ""}
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                {active.status === "Assigned to Chef" && (
                  <Button
                    className="gap-1.5"
                    disabled={!canCook}
                    onClick={() => handleStatus("Accepted")}
                  >
                    <CheckCircle2 className="h-4 w-4" /> Accept Plan
                  </Button>
                )}
                {active.status === "Accepted" && (
                  <Button
                    className="gap-1.5"
                    disabled={!canCook}
                    onClick={() => handleStatus("Preparing")}
                  >
                    <CookingPot className="h-4 w-4" /> Start Cooking
                  </Button>
                )}
                {active.status === "Preparing" && (
                  <Button
                    className="gap-1.5"
                    disabled={!canCook}
                    onClick={() => handleStatus("Completed")}
                  >
                    <CheckCircle2 className="h-4 w-4" /> Mark Order Completed
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {(shortages.length > 0 || openUrgent.length > 0) && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="space-y-1">
                  <p className="font-semibold">Cooking is blocked until shortages are resolved.</p>
                  {shortages.map((s) => (
                    <p key={s.id}>
                      {itemsById[s.itemId]?.name ?? s.itemId}: short {formatQty(s.shortageQty)}{" "}
                      {s.unit}
                    </p>
                  ))}
                  {openUrgent.length > 0 && (
                    <p>
                      {openUrgent.length} urgent request(s) with Store Manager / Purchase Manager —
                      you will be notified when stock is available.
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-left text-slate-500">
                  <tr>
                    <th className="p-2.5 font-medium">Ingredient</th>
                    <th className="p-2.5 font-medium">Required</th>
                    <th className="p-2.5 font-medium">Allocated</th>
                    <th className="p-2.5 font-medium">Issued</th>
                    <th className="p-2.5 font-medium">Shortage</th>
                    <th className="p-2.5 font-medium">Store Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {active.requirements.map((r) => {
                    const stock =
                      stockItems.find((s) => s.itemId === r.itemId)?.storeStock ??
                      itemsById[r.itemId]?.stock ??
                      0;
                    return (
                      <tr key={r.id} className="border-t border-slate-100">
                        <td className="p-2.5">
                          <p className="font-medium text-slate-900">
                            {itemsById[r.itemId]?.name ?? r.itemId}
                          </p>
                          <p className="text-slate-400">{r.unit}</p>
                        </td>
                        <td className="p-2.5">{formatQty(r.requiredQty)}</td>
                        <td className="p-2.5 font-medium text-emerald-700">
                          {formatQty(r.allocatedQty)}
                        </td>
                        <td className="p-2.5 text-slate-600">{formatQty(r.issuedQty ?? 0)}</td>
                        <td className="p-2.5">
                          {r.shortageQty > 0 ? (
                            <span className="font-semibold text-rose-600">
                              {formatQty(r.shortageQty)}
                            </span>
                          ) : (
                            <span className="text-emerald-700">0</span>
                          )}
                        </td>
                        <td className="p-2.5 text-slate-500">{formatQty(stock)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {planUrgent.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-700">Urgent stock requests</p>
                {planUrgent.map((u) => (
                  <div
                    key={u.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-primary">{u.requestNumber}</span>
                      <span className="mx-2 font-medium text-slate-800">
                        {itemsById[u.itemId]?.name ?? u.itemId}
                      </span>
                      <span className="text-slate-500">
                        required {formatQty(u.requiredQty)} · short{" "}
                        <span className="font-semibold text-rose-600">
                          {formatQty(u.shortageQty)}
                        </span>{" "}
                        {u.unit}
                      </span>
                      {u.linkedPrCode && (
                        <span className="ml-2 text-slate-500">· PR {u.linkedPrCode}</span>
                      )}
                    </div>
                    <Badge variant={urgentBadgeVariant(u.status)}>{u.status}</Badge>
                  </div>
                ))}
              </div>
            )}

            <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
              <Input
                placeholder="Kitchen note (prep sequence, substitution, hold reason...)"
                value={chefNotes}
                onChange={(e) => setChefNotes(e.target.value)}
              />
              <Button variant="outline" className="gap-1.5" onClick={openUrgentDialog} disabled={!canCook}>
                <Send className="h-4 w-4" /> Request Missing Stock
              </Button>
            </div>

            <p className="flex items-center gap-1 text-[11px] text-slate-400">
              <Clock className="h-3 w-3" /> Allocation is reserved during verification; store stock
              is deducted only when stock is issued or the order is completed.
            </p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Completed Kitchen Orders ({completed.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {completed.length === 0 ? (
            <p className="py-4 text-center text-slate-400">No completed orders yet.</p>
          ) : (
            completed.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 px-3 py-2"
              >
                <div>
                  <span className="font-mono font-semibold text-primary">{p.planNumber}</span>
                  <span className="mx-2 text-slate-700">{p.orderNumbers.join(", ")}</span>
                  {p.chefNotes && <span className="text-slate-500">· {p.chefNotes}</span>}
                </div>
                <Badge variant="success">Completed</Badge>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Urgent Stock Request</DialogTitle>
            <DialogDescription>
              Sent to Store Manager with required, available, and shortage quantities.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Ingredient</Label>
              <Select value={urgentItemId} onValueChange={handleItemChange}>
                <SelectTrigger>
                  <SelectValue placeholder="Select ingredient" />
                </SelectTrigger>
                <SelectContent>
                  {active?.requirements
                    .filter((r) => r.shortageQty > 0)
                    .map((r) => (
                      <SelectItem key={r.id} value={r.itemId}>
                        {itemsById[r.itemId]?.name ?? r.itemId} — short{" "}
                        {formatQty(r.shortageQty)} {r.unit}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Required Qty</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={requiredQty}
                  onChange={(e) => setRequiredQty(Number(e.target.value) || 0)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Available Qty</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={availableQty}
                  onChange={(e) => setAvailableQty(Number(e.target.value) || 0)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Shortage</Label>
                <Input
                  readOnly
                  value={Math.max(0, requiredQty - availableQty).toFixed(2)}
                  className="bg-slate-50 font-semibold text-rose-600"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-400">
              Main Store balance now: {formatQty(urgentStock)} {active?.requirements.find((r) => r.itemId === urgentItemId)?.unit ?? ""}
            </p>
            <div className="space-y-1.5">
              <Label className="text-xs">Urgency</Label>
              <Select value={urgency} onValueChange={(v) => setUrgency(v as "High" | "Critical")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="High">High</SelectItem>
                  <SelectItem value="Critical">Critical</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Reason</Label>
              <Input
                placeholder="e.g. sauce prep needs 6 kg, only 1 kg left in kitchen store"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button className="gap-1.5" onClick={submitUrgent} disabled={!urgentItemId}>
                <Send className="h-4 w-4" /> Send to Store Manager
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
