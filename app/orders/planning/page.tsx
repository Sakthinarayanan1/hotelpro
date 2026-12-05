"use client";

import { useState } from "react";
import { CalendarClock, CheckCircle2, Layers, RotateCcw } from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useOrderPlanningStore } from "@/store/useOrderPlanningStore";
import { canPerform } from "@/lib/permissions";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { OrderPriority } from "@/types/order-planning";

export default function AdminOrderPlanningPage() {
  const { itemsById, role } = useCatalogueStore();
  const {
    orders,
    plans,
    logs,
    confirmOrder,
    createOrderPlan,
    resetOrderWorkflowDemo,
  } = useOrderPlanningStore();

  const canPlan = canPerform(role, "order.plan");
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [planPriority, setPlanPriority] = useState<OrderPriority>("High");
  const [adminNotes, setAdminNotes] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const openOrders = orders.filter(
    (o) => o.status === "Submitted" || o.status === "Confirmed"
  );

  const toggleOrder = (id: string) => {
    setSelectedOrderIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleConsolidate = () => {
    const res = createOrderPlan(selectedOrderIds, planPriority, adminNotes, role);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Failed to create plan." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Order Plan ${res.code} created and assigned to Store Manager for stock verification.`,
    });
    setSelectedOrderIds([]);
    setAdminNotes("");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-2xl font-semibold text-slate-900">
            Admin Order Planning & Consolidation
          </h2>
          <p className="text-sm text-slate-500">
            Review incoming Manager/Cashier orders, consolidate into preparation plans, and assign to Store Manager.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => {
            resetOrderWorkflowDemo();
            setFeedback({ type: "success", message: "Order workflow demo reset." });
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset Demo
        </Button>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Incoming Orders for Planning */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Layers className="h-4 w-4 text-primary" /> Pending & Confirmed Orders ({openOrders.length})
            </CardTitle>
            <CardDescription>
              Select one or multiple orders to consolidate into an Order Plan for Store Manager.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={planPriority}
              onValueChange={(v) => setPlanPriority(v as OrderPriority)}
            >
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Normal">Normal</SelectItem>
                <SelectItem value="High">High</SelectItem>
                <SelectItem value="Urgent">Urgent</SelectItem>
              </SelectContent>
            </Select>
            <Input
              placeholder="Admin plan notes..."
              className="w-48"
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
            />
            <Button
              disabled={!canPlan || selectedOrderIds.length === 0}
              onClick={handleConsolidate}
              className="gap-1.5"
            >
              <CalendarClock className="h-4 w-4" /> Create & Assign Plan ({selectedOrderIds.length})
            </Button>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Select</th>
                <th className="pb-3 font-medium">Order #</th>
                <th className="pb-3 font-medium">Customer / Outlet</th>
                <th className="pb-3 font-medium">Ordered Items</th>
                <th className="pb-3 font-medium">Required By</th>
                <th className="pb-3 font-medium">Priority</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 text-right font-medium">Confirm</th>
              </tr>
            </thead>
            <tbody>
              {openOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    All submitted orders have been consolidated into plans.
                  </td>
                </tr>
              ) : (
                openOrders.map((ord) => (
                  <tr key={ord.id} className="border-b border-slate-50">
                    <td className="py-3">
                      <Checkbox
                        checked={selectedOrderIds.includes(ord.id)}
                        onCheckedChange={() => toggleOrder(ord.id)}
                      />
                    </td>
                    <td className="py-3 font-mono text-xs font-semibold text-primary">
                      {ord.orderNumber}
                    </td>
                    <td className="py-3">
                      <p className="font-medium text-slate-900">{ord.customerOrTable}</p>
                      <p className="text-xs text-slate-500">
                        {ord.outlet} · By {ord.createdBy}
                      </p>
                    </td>
                    <td className="py-3 text-xs text-slate-600">
                      {ord.items
                        .map((i) => `${itemsById[i.itemId]?.name ?? i.itemId} (${i.qty} ${i.unit})`)
                        .join(", ")}
                    </td>
                    <td className="py-3 text-xs text-slate-600">{ord.requiredBy}</td>
                    <td className="py-3">
                      <Badge variant={ord.priority === "Urgent" ? "destructive" : "secondary"}>
                        {ord.priority}
                      </Badge>
                    </td>
                    <td className="py-3">
                      <Badge variant="outline">{ord.status}</Badge>
                    </td>
                    <td className="py-3 text-right">
                      {ord.status === "Submitted" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!canPlan}
                          onClick={() => confirmOrder(ord.id, role)}
                          className="gap-1"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Confirm
                        </Button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Active & Historical Plans */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Order Plans & Status Tracking ({plans.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Plan #</th>
                <th className="pb-3 font-medium">Orders</th>
                <th className="pb-3 font-medium">Materials</th>
                <th className="pb-3 font-medium">Priority</th>
                <th className="pb-3 font-medium">Assigned Store Mgr</th>
                <th className="pb-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {plans.map((p) => (
                <tr key={p.id} className="border-b border-slate-50">
                  <td className="py-3 font-mono text-xs font-semibold text-primary">
                    {p.planNumber}
                  </td>
                  <td className="py-3 text-xs font-medium">{p.orderNumbers.join(", ")}</td>
                  <td className="py-3 text-xs text-slate-600">{p.requirements.length} items</td>
                  <td className="py-3">
                    <Badge variant={p.priority === "Urgent" ? "destructive" : "secondary"}>
                      {p.priority}
                    </Badge>
                  </td>
                  <td className="py-3 text-xs text-slate-600">{p.assignedStoreManager}</td>
                  <td className="py-3">
                    <Badge
                      variant={
                        p.status === "Completed"
                          ? "success"
                          : p.status.includes("Shortage")
                          ? "destructive"
                          : "outline"
                      }
                    >
                      {p.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Activity Log */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Workflow Activity Log</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {logs.slice(0, 10).map((l) => (
            <div
              key={l.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2"
            >
              <div>
                <span className="font-mono font-semibold text-primary">{l.entityNumber}</span>
                <span className="mx-2 font-semibold text-slate-800">{l.action}</span>
                <span className="text-slate-600">{l.details}</span>
              </div>
              <span className="text-slate-400">
                {l.actor} · {l.createdAt.slice(0, 16).replace("T", " ")}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
