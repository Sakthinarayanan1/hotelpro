"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2, Send, Search, ClipboardList } from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useOrderPlanningStore } from "@/store/useOrderPlanningStore";
import { canPerform } from "@/lib/permissions";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CustomerOrder, OrderPriority } from "@/types/order-planning";
import { MEAL_PERIODS } from "@/types/sales";
import type { MealPeriod } from "@/types/sales";

export default function CreateOrderPage() {
  const { items, itemsById, role } = useCatalogueStore();
  const { orders, plans, createCustomerOrder } = useOrderPlanningStore();

  const canCreate = canPerform(role, "order.create");
  const [customerOrTable, setCustomerOrTable] = useState("");
  const [outlet, setOutlet] = useState<CustomerOrder["outlet"]>("Main Kitchen");
  const [orderType, setOrderType] = useState<"Table" | "Event">("Table");
  const [eventName, setEventName] = useState("");
  const [eventDate, setEventDate] = useState("2026-12-05");
  const [guestCount, setGuestCount] = useState("100");
  const [priority, setPriority] = useState<OrderPriority>("Normal");
  const [requiredBy, setRequiredBy] = useState("2026-12-04 19:30");
  const [notes, setNotes] = useState("");
  const [search, setSearch] = useState("");
  const [lines, setLines] = useState<
    {
      itemId: string;
      qty: number;
      unit: string;
      specialInstructions: string;
      prepDetails: string;
      mealPeriod: MealPeriod;
    }[]
  >([]);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const searchableItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((i) => !i.hidden)
      .filter(
        (i) =>
          !q || i.name.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [items, search]);

  const addLine = (itemId: string) => {
    const item = itemsById[itemId];
    if (!item) return;
    setLines((prev) => {
      const idx = prev.findIndex((l) => l.itemId === itemId);
      if (idx >= 0) {
        return prev.map((l, i) => (i === idx ? { ...l, qty: l.qty + 1 } : l));
      }
      return [
        ...prev,
        {
          itemId,
          qty: 5,
          unit: item.baseUnit,
          specialInstructions: "",
          prepDetails: "",
          mealPeriod: "Lunch",
        },
      ];
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createCustomerOrder(
      {
        customerOrTable,
        outlet,
        orderType,
        eventName,
        eventDate,
        guestCount: Number(guestCount) || undefined,
        priority,
        requiredBy,
        items: lines,
        notes,
      },
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Failed to submit order." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Order ${res.code} submitted to Admin Order Planning dashboard.`,
    });
    setCustomerOrTable("");
    setNotes("");
    setLines([]);
    setEventName("");
    setGuestCount("100");
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-heading text-2xl font-semibold text-slate-900">
          Create & Track Customer Orders
        </h2>
        <p className="text-sm text-slate-500">
          Submit customer/table/banquet orders with preparation details to Admin and track live progress.
        </p>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">1. Order Details</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs">Customer / Table / Banquet Hall</Label>
              <Input
                placeholder="e.g., Table 8, VIP Room 305, Banquet Hall B"
                value={customerOrTable}
                onChange={(e) => setCustomerOrTable(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Outlet</Label>
              <Select
                value={outlet}
                onValueChange={(v) => setOutlet(v as CustomerOrder["outlet"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Main Kitchen">Main Kitchen</SelectItem>
                  <SelectItem value="Outlet A">Outlet A</SelectItem>
                  <SelectItem value="Outlet B">Outlet B</SelectItem>
                  <SelectItem value="Banquet">Banquet</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Order Type</Label>
              <Select
                value={orderType}
                onValueChange={(v) => setOrderType(v as "Table" | "Event")}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Table">Table / Room Order</SelectItem>
                  <SelectItem value="Event">Event / Bulk Order</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Priority</Label>
              <Select
                value={priority}
                onValueChange={(v) => setPriority(v as OrderPriority)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Normal">Normal</SelectItem>
                  <SelectItem value="High">High</SelectItem>
                  <SelectItem value="Urgent">Urgent</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Required By</Label>
              <Input
                value={requiredBy}
                onChange={(e) => setRequiredBy(e.target.value)}
                required
              />
            </div>
            {orderType === "Event" && (
              <>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs">Event / Function Name</Label>
                  <Input
                    placeholder="e.g. Sharma wedding reception"
                    value={eventName}
                    onChange={(e) => setEventName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Event Date</Label>
                  <Input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Guest Count</Label>
                  <Input
                    type="number"
                    min="1"
                    value={guestCount}
                    onChange={(e) => setGuestCount(e.target.value)}
                  />
                </div>
              </>
            )}
            <div className="space-y-1.5 sm:col-span-3">
              <Label className="text-xs">General Order Notes</Label>
              <Input
                placeholder="Allergies, service sequence, delivery instructions..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">2. Add Ordered Items</CardTitle>
            <CardDescription>Pick items from Catalogue and enter quantities & prep instructions.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="relative max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Search Catalogue items..."
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              {searchableItems.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => addLine(it.id)}
                  className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-left text-xs hover:border-primary hover:bg-primary/5"
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate font-medium text-slate-900">{it.name}</p>
                    <p className="text-slate-500">
                      {it.sku} · {it.baseUnit}
                    </p>
                  </div>
                  <Plus className="h-4 w-4 shrink-0 text-primary" />
                </button>
              ))}
            </div>

            {lines.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-left text-slate-500">
                    <tr>
                      <th className="p-2.5 font-medium">Item</th>
                      <th className="p-2.5 font-medium">Meal</th>
                      <th className="p-2.5 font-medium">Qty</th>
                      <th className="p-2.5 font-medium">Special Instructions</th>
                      <th className="p-2.5 font-medium">Prep Details</th>
                      <th className="p-2.5 text-right font-medium">Remove</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l, idx) => {
                      const item = itemsById[l.itemId];
                      return (
                        <tr key={l.itemId} className="border-t border-slate-100">
                          <td className="p-2.5 font-medium text-slate-900">
                            {item?.name} ({l.unit})
                          </td>
                          <td className="p-2.5">
                            <select
                              className="h-7 rounded-md border border-slate-200 bg-white px-1.5 text-xs"
                              value={l.mealPeriod}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((x, i) =>
                                    i === idx
                                      ? { ...x, mealPeriod: e.target.value as MealPeriod }
                                      : x
                                  )
                                )
                              }
                            >
                              {MEAL_PERIODS.map((meal) => (
                                <option key={meal} value={meal}>
                                  {meal}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="p-2.5">
                            <Input
                              type="number"
                              min="1"
                              className="h-7 w-20 text-xs"
                              value={l.qty}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((x, i) =>
                                    i === idx ? { ...x, qty: Number(e.target.value) || 1 } : x
                                  )
                                )
                              }
                            />
                          </td>
                          <td className="p-2.5">
                            <Input
                              className="h-7 text-xs"
                              placeholder="Spice level, plating..."
                              value={l.specialInstructions}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((x, i) =>
                                    i === idx
                                      ? { ...x, specialInstructions: e.target.value }
                                      : x
                                  )
                                )
                              }
                            />
                          </td>
                          <td className="p-2.5">
                            <Input
                              className="h-7 text-xs"
                              placeholder="Chafing dish, pack..."
                              value={l.prepDetails}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((x, i) =>
                                    i === idx ? { ...x, prepDetails: e.target.value } : x
                                  )
                                )
                              }
                            />
                          </td>
                          <td className="p-2.5 text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                setLines((prev) => prev.filter((_, i) => i !== idx))
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-500" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end">
              <Button type="submit" className="gap-2" disabled={!canCreate || lines.length === 0}>
                <Send className="h-4 w-4" /> Submit Order to Admin
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      {/* Order Tracking Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardList className="h-4 w-4 text-primary" /> Submitted Orders & Live Tracking ({orders.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Order #</th>
                <th className="pb-3 font-medium">Customer / Table</th>
                <th className="pb-3 font-medium">Outlet</th>
                <th className="pb-3 font-medium">Items</th>
                <th className="pb-3 font-medium">Priority</th>
                <th className="pb-3 font-medium">Plan</th>
                <th className="pb-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((ord) => {
                const plan = ord.planId ? plans.find((p) => p.id === ord.planId) : undefined;
                return (
                  <tr key={ord.id} className="border-b border-slate-50">
                    <td className="py-3 font-mono text-xs font-semibold text-primary">
                      {ord.orderNumber}
                    </td>
                    <td className="py-3">
                      <p className="font-medium text-slate-900">{ord.customerOrTable}</p>
                      <p className="text-xs text-slate-500">
                        {ord.orderType === "Event" && ord.eventName
                          ? `${ord.eventName} · ${ord.guestCount ?? 0} guests · `
                          : ""}
                        By {ord.createdBy} · Due {ord.requiredBy}
                      </p>
                    </td>
                    <td className="py-3 text-slate-600">{ord.outlet}</td>
                    <td className="py-3 text-xs text-slate-600">
                      {ord.items
                        .map((i) => `${itemsById[i.itemId]?.name ?? i.itemId} (${i.qty} ${i.unit})`)
                        .join(", ")}
                    </td>
                    <td className="py-3">
                      <Badge variant={ord.priority === "Urgent" ? "destructive" : "secondary"}>
                        {ord.priority}
                      </Badge>
                    </td>
                    <td className="py-3 font-mono text-xs text-slate-600">
                      {plan ? `${plan.planNumber} (${plan.status})` : "Pending Admin"}
                    </td>
                    <td className="py-3">
                      <Badge
                        variant={
                          ord.status === "Completed"
                            ? "success"
                            : ord.status === "On Hold – Stock Shortage"
                            ? "destructive"
                            : "outline"
                        }
                      >
                        {ord.status}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
