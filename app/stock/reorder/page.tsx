"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  PackageSearch,
  Pencil,
  Send,
  ShoppingCart,
  X,
} from "lucide-react";
import type { Item, ReplenishmentRequest, StockItem } from "@/types";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { useReorderStore } from "@/store/useReorderStore";
import { useProcurementStore } from "@/store/useProcurementStore";
import { canPerform } from "@/lib/permissions";
import { RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import {
  ACTIVE_REPLENISHMENT_STATUSES,
  conditionBadgeClass,
  daysOfCover,
  formatQty,
  preferredVendorFor,
  reorderPriorityBadgeClass,
  replenishmentStatusBadgeClass,
  requestTotalQty,
  stockCondition,
  suggestedOrderQuantity,
  suggestedReorderLevels,
  type StockCondition,
} from "@/lib/reorder-utils";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type FilterKey = "all" | "low" | "out" | "critical" | "requests";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "All Products" },
  { key: "low", label: "Low Stock" },
  { key: "out", label: "Out of Stock" },
  { key: "critical", label: "Critical" },
  { key: "requests", label: "Requests Submitted" },
];

interface Row {
  si: StockItem;
  item: Item;
  categoryName: string;
  total: number;
  condition: StockCondition;
  suggested: number;
  cover: number | null;
  vendorName: string;
  vendorId?: string;
  activeRequest?: ReplenishmentRequest;
  latestRequest?: ReplenishmentRequest;
}

interface ToastState {
  type: "success" | "error";
  message: string;
}

export default function ReorderPage() {
  const itemsById = useCatalogueStore((s) => s.itemsById);
  const categories = useCatalogueStore((s) => s.categories);
  const role = useCatalogueStore((s) => s.role);

  const stockItems = useStockStore((s) => s.stockItems);
  const vendors = useProcurementStore((s) => s.vendors);
  const vendorPrices = useProcurementStore((s) => s.vendorPrices);

  const requests = useReorderStore((s) => s.requests);
  const notifications = useReorderStore((s) => s.notifications);
  const setReorderLevel = useReorderStore((s) => s.setReorderLevel);
  const raiseRequest = useReorderStore((s) => s.raiseRequest);
  const markNotificationRead = useReorderStore((s) => s.markNotificationRead);

  const canSetLevel = canPerform(role, "reorder.setLevel");
  const canRaiseRequest = canPerform(role, "reorder.raiseRequest");
  const canReviewRequests = canPerform(role, "reorder.review");

  const [filter, setFilter] = useState<FilterKey>("all");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftLevel, setDraftLevel] = useState("");
  const [levelError, setLevelError] = useState<string | null>(null);

  const [raiseTarget, setRaiseTarget] = useState<Row | null>(null);
  const [raiseQty, setRaiseQty] = useState("");
  const [raisePriority, setRaisePriority] = useState<"Normal" | "Urgent">("Normal");
  const [raiseStore, setRaiseStore] = useState("Main Store");
  const [raiseError, setRaiseError] = useState<string | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const allRows = useMemo<Row[]>(() => {
    return stockItems
      .flatMap((si) => {
        const item = itemsById[si.itemId];
        if (!item) return [];
        const total =
          si.storeStock +
          (si.outletStock["Outlet A"] ?? 0) +
          (si.outletStock["Outlet B"] ?? 0);
        const category = categories.find((c) => c.id === item.categoryId);
        const pack = item.packs[0];
        const vendor = preferredVendorFor({
          itemId: item.id,
          packId: pack?.id,
          itemVendors: item.vendors,
          vendors,
          vendorPrices,
        });
        const activeRequest = requests.find(
          (r) =>
            ACTIVE_REPLENISHMENT_STATUSES.includes(r.status) &&
            r.items.some((line) => line.itemId === item.id)
        );
        const latestRequest = requests.find((r) =>
          r.items.some((line) => line.itemId === item.id)
        );
        return [
          {
            si,
            item,
            categoryName: category?.name ?? "Uncategorised",
            total,
            condition: stockCondition(total, si.reorderLevel),
            suggested: suggestedOrderQuantity(total, si.reorderLevel),
            cover: daysOfCover(total, si.dailyConsumption),
            vendorName: vendor?.name ?? "—",
            vendorId: vendor?.id,
            activeRequest,
            latestRequest,
          },
        ];
      })
      .sort((a, b) => a.total - b.total);
  }, [stockItems, itemsById, categories, requests, vendors, vendorPrices]);

  const visibleRows = useMemo(() => {
    const query = q.trim().toLowerCase();
    return allRows.filter((row) => {
      if (
        query &&
        !row.item.name.toLowerCase().includes(query) &&
        !row.item.sku.toLowerCase().includes(query)
      ) {
        return false;
      }
      if (cat !== "All" && row.categoryName !== cat) return false;
      switch (filter) {
        case "low":
          return row.total > 0 && row.total <= row.si.reorderLevel;
        case "out":
          return row.total <= 0;
        case "critical":
          return row.total <= row.si.reorderLevel / 2;
        case "requests":
          return Boolean(row.latestRequest);
        default:
          return true;
      }
    });
  }, [allRows, filter, q, cat]);

  const myRequests = useMemo(
    () =>
      role === "store_keeper" || role === "store_manager"
        ? requests.filter((r) => r.requestedByRole === role)
        : requests,
    [requests, role]
  );

  const lowStockCount = allRows.filter(
    (r) => r.total > 0 && r.total <= r.si.reorderLevel
  ).length;
  const criticalCount = allRows.filter(
    (r) => r.total <= r.si.reorderLevel / 2
  ).length;
  const pendingCount = requests.filter(
    (r) =>
      r.status === "Pending Review" ||
      r.status === "Under Review" ||
      r.status === "Vendor Selection"
  ).length;

  const myNotifications = useMemo(
    () =>
      notifications.filter(
        (n) => !n.read && (role === "admin" || n.audienceRole === role)
      ),
    [notifications, role]
  );

  const startEditing = (row: Row) => {
    if (!canSetLevel) return;
    setEditingId(row.si.itemId);
    setDraftLevel(String(row.si.reorderLevel));
    setLevelError(null);
  };

  const saveLevel = (row: Row) => {
    const value = Number(draftLevel);
    const result = setReorderLevel(row.si.itemId, value, role);
    if (!result.ok) {
      setLevelError(result.error ?? "Could not save the reorder level.");
      return;
    }
    setEditingId(null);
    setLevelError(null);
    setToast({
      type: "success",
      message: `${row.item.name} reorder level updated to ${formatQty(value)} ${row.item.baseUnit}.`,
    });
  };

  const openRaiseDialog = (row: Row) => {
    setRaiseTarget(row);
    setRaiseQty(String(row.suggested || 1));
    setRaisePriority("Normal");
    setRaiseStore("Main Store");
    setRaiseError(null);
  };

  const submitRequest = () => {
    if (!raiseTarget) return;
    const qty = Number(raiseQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setRaiseError("Enter a requested quantity greater than zero.");
      return;
    }
    const result = raiseRequest(
      {
        items: [
          {
            itemId: raiseTarget.item.id,
            requestedQty: qty,
            remarks: `Stock ${formatQty(raiseTarget.total)} ${raiseTarget.item.baseUnit} at or below reorder level ${formatQty(raiseTarget.si.reorderLevel)}.`,
          },
        ],
        store: raiseStore,
        priority: raisePriority,
        notes: `Stock ${formatQty(raiseTarget.total)} ${raiseTarget.item.baseUnit} at or below reorder level ${formatQty(raiseTarget.si.reorderLevel)}.`,
      },
      role
    );
    if (!result.ok) {
      setRaiseError(result.error ?? "Could not send the replenishment request.");
      return;
    }
    setRaiseTarget(null);
    setToast({
      type: "success",
      message: `Replenishment request ${result.code} successfully sent to Purchase Manager.`,
    });
  };

  const categoriesInUse = useMemo(
    () => Array.from(new Set(allRows.map((r) => r.categoryName))).sort(),
    [allRows]
  );

  return (
    <RoleAccessGate screen="S7" title="Reorder & Low Stock">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="font-heading text-2xl font-semibold text-slate-900">
              S7 · Reorder &amp; Low Stock
            </h2>
            <p className="text-sm text-slate-500">
              Configure reorder levels and send replenishment requests to the
              Purchase Manager without leaving this screen.
            </p>
          </div>
          {canReviewRequests ? (
            <Link href="/procurement/requests">
              <Button variant="outline" className="gap-2">
                <FileText className="h-4 w-4" /> Purchase Manager Inbox
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          ) : (
            <Badge variant="outline" className="w-fit bg-white">
              Requester: {role === "store_manager" ? "Store Manager" : role === "store_keeper" ? "Store Keeper" : "Admin"}
            </Badge>
          )}
        </div>

        {myNotifications.length > 0 && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
            <div className="mb-2 flex items-center gap-2 text-sm font-medium text-emerald-900">
              <Bell className="h-4 w-4" /> Purchase Manager updates
              <Badge variant="success">{myNotifications.length} new</Badge>
            </div>
            <div className="space-y-1.5">
              {myNotifications.slice(0, 4).map((notification) => (
                <div
                  key={notification.id}
                  className="flex items-start gap-2 rounded-md bg-white/80 px-3 py-2 text-xs text-emerald-900"
                >
                  <span className="flex-1">{notification.message}</span>
                  <Link
                    href={`/procurement/reorder/${notification.requestId}`}
                    className="shrink-0 font-medium text-primary hover:underline"
                  >
                    Track
                  </Link>
                  <button
                    type="button"
                    onClick={() => markNotificationRead(notification.id)}
                    className="rounded p-0.5 text-emerald-700/60 hover:text-emerald-900"
                    aria-label="Dismiss update"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {canReviewRequests && (
          <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">
            <FileText className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Reorder requests appear in the Purchase Manager inbox on Purchase
              Requests (P1). The Purchase Manager reviews items, selects vendors and
              creates purchase orders; the request then tracks progress here.
            </span>
          </div>
        )}

        {/* Summary cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: "Low Stock Items",
              value: lowStockCount,
              icon: PackageSearch,
              color: "text-amber-600 bg-amber-50",
            },
            {
              label: "Critical Stock Items",
              value: criticalCount,
              icon: AlertTriangle,
              color: "text-red-600 bg-red-50",
            },
            {
              label: "Requests Sent",
              value: myRequests.length,
              icon: Send,
              color: "text-blue-600 bg-blue-50",
            },
            {
              label: "Pending Purchase Manager Approval",
              value: pendingCount,
              icon: Clock,
              color: "text-violet-600 bg-violet-50",
            },
          ].map((stat) => (
            <Card key={stat.label}>
              <CardContent className="flex items-center gap-4 p-4">
                <div
                  className={cn(
                    "flex h-10 w-10 items-center justify-center rounded-lg",
                    stat.color
                  )}
                >
                  <stat.icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">{stat.label}</p>
                  <p className="text-xl font-semibold text-slate-900">
                    {stat.value}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  filter === item.key
                    ? "border-primary bg-primary text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search product or SKU..."
              className="w-full sm:w-56"
            />
            <select
              value={cat}
              onChange={(e) => setCat(e.target.value)}
              className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700"
            >
              <option value="All">All Categories</option>
              {categoriesInUse.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Product table */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base">
              Products ({visibleRows.length})
            </CardTitle>
            <p className="text-xs text-slate-500">
              Click a reorder level to edit it inline.
            </p>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1120px] text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5 text-left font-medium">Product</th>
                    <th className="px-3 py-2.5 text-left font-medium">Category</th>
                    <th className="px-3 py-2.5 text-right font-medium">Current Stock</th>
                    <th className="px-3 py-2.5 text-right font-medium">Reorder Level</th>
                    <th className="px-3 py-2.5 text-right font-medium">Daily Consumption</th>
                    <th className="px-3 py-2.5 text-right font-medium">Days of Cover</th>
                    <th className="px-3 py-2.5 text-right font-medium">Suggested Order Qty</th>
                    <th className="px-3 py-2.5 text-left font-medium">Preferred Vendor</th>
                    <th className="px-3 py-2.5 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row) => {
                    const isEditing = editingId === row.si.itemId;
                    const isCritical = row.total <= row.si.reorderLevel / 2;
                    return (
                      <tr
                        key={row.si.itemId}
                        className="border-t border-slate-100 align-top transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-3 py-3">
                          <p className="font-medium text-slate-900">{row.item.name}</p>
                          <p className="text-xs text-slate-500">
                            {row.item.sku} · {row.item.baseUnit}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {row.categoryName}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <p
                            className={cn(
                              "font-semibold",
                              row.total <= 0
                                ? "text-red-600"
                                : row.total <= row.si.reorderLevel
                                ? "text-amber-700"
                                : "text-slate-900"
                            )}
                          >
                            {formatQty(row.total)}{" "}
                            <span className="text-xs font-normal text-slate-400">
                              {row.item.baseUnit}
                            </span>
                          </p>
                          <Badge
                            className={cn(
                              "mt-1",
                              conditionBadgeClass(row.condition)
                            )}
                          >
                            {row.condition}
                          </Badge>
                        </td>
                        <td className="px-3 py-3 text-right">
                          {canSetLevel ? (
                            isEditing ? (
                              <div className="flex flex-col items-end gap-1.5">
                                <div className="flex items-center gap-1">
                                  <Input
                                    autoFocus
                                    type="number"
                                    min={0}
                                    step="1"
                                    value={draftLevel}
                                    onChange={(e) => {
                                      setDraftLevel(e.target.value);
                                      setLevelError(null);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") saveLevel(row);
                                      if (e.key === "Escape") setEditingId(null);
                                    }}
                                    className="h-8 w-20 text-right"
                                  />
                                  <Button
                                    size="sm"
                                    className="h-8 gap-1 px-2"
                                    onClick={() => saveLevel(row)}
                                  >
                                    <Check className="h-3.5 w-3.5" /> Save
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-8 px-1.5"
                                    onClick={() => setEditingId(null)}
                                    aria-label="Cancel reorder level edit"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                                {suggestedReorderLevels(row.si.dailyConsumption).length > 0 && (
                                  <div className="flex flex-wrap items-center justify-end gap-1">
                                    <span className="text-[10px] text-slate-400">
                                      Suggested:
                                    </span>
                                    {suggestedReorderLevels(row.si.dailyConsumption).map(
                                      (value) => (
                                        <button
                                          key={value}
                                          type="button"
                                          onClick={() => {
                                            setDraftLevel(String(value));
                                            setLevelError(null);
                                          }}
                                          className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-200"
                                        >
                                          {formatQty(value)}
                                        </button>
                                      )
                                    )}
                                  </div>
                                )}
                                {levelError && (
                                  <p className="text-[10px] text-red-600">{levelError}</p>
                                )}
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => startEditing(row)}
                                className="group inline-flex items-center gap-1 rounded px-1 py-0.5 font-medium text-slate-900 hover:bg-slate-100"
                                title="Click to edit the reorder level"
                              >
                                {formatQty(row.si.reorderLevel)}
                                <Pencil className="h-3 w-3 text-slate-400 group-hover:text-primary" />
                              </button>
                            )
                          ) : (
                            <span className="font-medium text-slate-900">
                              {formatQty(row.si.reorderLevel)}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right text-slate-600">
                          {formatQty(row.si.dailyConsumption)}{" "}
                          <span className="text-xs text-slate-400">
                            {row.item.baseUnit}/day
                          </span>
                        </td>
                        <td
                          className={cn(
                            "px-3 py-3 text-right",
                            row.cover !== null && row.cover < 3
                              ? "font-semibold text-red-600"
                              : "text-slate-600"
                          )}
                        >
                          {row.cover === null ? "—" : `${row.cover.toFixed(1)} d`}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <p className="font-semibold text-primary">
                            {formatQty(row.suggested)}{" "}
                            <span className="text-xs font-normal text-slate-400">
                              {row.item.baseUnit}
                            </span>
                          </p>
                          <p className="text-[10px] text-slate-400">
                            Target {formatQty(row.si.reorderLevel * 2)}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {row.vendorName}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {!canRaiseRequest ? (
                            <span className="text-xs text-slate-400">View only</span>
                          ) : row.activeRequest ? (
                            <div className="flex flex-col items-end gap-1">
                              <Badge
                                className={replenishmentStatusBadgeClass(
                                  row.activeRequest.status
                                )}
                              >
                                {row.activeRequest.status}
                              </Badge>
                              <span className="text-[10px] text-slate-400">
                                {row.activeRequest.code}
                              </span>
                            </div>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1.5"
                              disabled={row.suggested <= 0}
                              title={
                                row.suggested <= 0
                                  ? "Stock is already above the target level"
                                  : "Raise a replenishment request"
                              }
                              onClick={() => openRaiseDialog(row)}
                            >
                              <ShoppingCart className="h-3.5 w-3.5" />
                              Raise Request
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {visibleRows.length === 0 && (
                    <tr>
                      <td
                        colSpan={9}
                        className="px-3 py-10 text-center text-sm text-slate-400"
                      >
                        No products match this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Requester history */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base">
              Replenishment Requests ({myRequests.length})
            </CardTitle>
            <p className="text-xs text-slate-500">
              Approving a request does not increase stock — goods received in P4
              update inventory.
            </p>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1080px] text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5 text-left font-medium">Request ID</th>
                    <th className="px-3 py-2.5 text-left font-medium">Products</th>
                    <th className="px-3 py-2.5 text-right font-medium">Total Qty</th>
                    <th className="px-3 py-2.5 text-left font-medium">Store / Outlet</th>
                    <th className="px-3 py-2.5 text-left font-medium">Priority</th>
                    <th className="px-3 py-2.5 text-left font-medium">Request Date</th>
                    <th className="px-3 py-2.5 text-left font-medium">Status</th>
                    <th className="px-3 py-2.5 text-left font-medium">Purchase Orders</th>
                    <th className="px-3 py-2.5 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {myRequests.map((request) => (
                    <tr
                      key={request.id}
                      className="border-t border-slate-100 hover:bg-slate-50/70"
                    >
                      <td className="px-3 py-2.5 font-mono text-xs font-semibold text-primary">
                        {request.code}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-slate-900">
                          {request.items.length} item
                          {request.items.length === 1 ? "" : "s"}
                        </p>
                        <p className="max-w-[220px] truncate text-xs text-slate-500">
                          {request.items
                            .map((line) => itemsById[line.itemId]?.name ?? line.itemId)
                            .join(", ")}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-700">
                        {formatQty(requestTotalQty(request))}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{request.store}</td>
                      <td className="px-3 py-2.5">
                        <Badge
                          className={reorderPriorityBadgeClass(request.priority)}
                        >
                          {request.priority}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {request.requestedDate}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge
                          className={replenishmentStatusBadgeClass(request.status)}
                        >
                          {request.status}
                        </Badge>
                        {request.rejectionReason && (
                          <p className="mt-1 max-w-[220px] text-[10px] text-red-600">
                            {request.rejectionReason}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">
                        {request.purchaseOrderCodes?.length
                          ? request.purchaseOrderCodes.join(", ")
                          : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <Link href={`/procurement/reorder/${request.id}`}>
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1.5"
                          >
                            Track <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {myRequests.length === 0 && (
                    <tr>
                      <td
                        colSpan={9}
                        className="px-3 py-8 text-center text-sm text-slate-400"
                      >
                        No reorder requests raised yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Raise request confirmation */}
      <Dialog
        open={Boolean(raiseTarget)}
        onOpenChange={(open) => {
          if (!open) setRaiseTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Raise Replenishment Request</DialogTitle>
            <DialogDescription>
              Confirm the quantity and send it straight to the Purchase Manager.
            </DialogDescription>
          </DialogHeader>

          {raiseTarget && (
            <div className="space-y-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {raiseTarget.item.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {raiseTarget.item.sku} · {raiseTarget.categoryName}
                    </p>
                  </div>
                  <Badge
                    className={conditionBadgeClass(raiseTarget.condition)}
                  >
                    {raiseTarget.condition}
                  </Badge>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <p className="text-[10px] uppercase text-slate-400">
                      Current Stock
                    </p>
                    <p className="font-semibold text-slate-900">
                      {formatQty(raiseTarget.total)} {raiseTarget.item.baseUnit}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-slate-400">
                      Reorder Level
                    </p>
                    <p className="font-semibold text-slate-900">
                      {formatQty(raiseTarget.si.reorderLevel)}{" "}
                      {raiseTarget.item.baseUnit}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-slate-400">
                      Suggested
                    </p>
                    <p className="font-semibold text-primary">
                      {formatQty(raiseTarget.suggested)}{" "}
                      {raiseTarget.item.baseUnit}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="raise-qty"
                  className="text-xs font-medium text-slate-600"
                >
                  Requested Quantity ({raiseTarget.item.baseUnit})
                </label>
                <Input
                  id="raise-qty"
                  type="number"
                  min="0.01"
                  step="any"
                  value={raiseQty}
                  onChange={(e) => {
                    setRaiseQty(e.target.value);
                    setRaiseError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") submitRequest();
                  }}
                />
                <p className="text-[11px] text-slate-500">
                  Target stock {formatQty(raiseTarget.si.reorderLevel * 2)}{" "}
                  {raiseTarget.item.baseUnit} ·{" "}
                  {formatQty(
                    Math.max(
                      0,
                      raiseTarget.si.reorderLevel * 2 - Number(raiseQty || 0)
                    )
                  )}{" "}
                  short of target after this order.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-600">
                    Priority
                  </label>
                  <Select
                    value={raisePriority}
                    onValueChange={(v) =>
                      setRaisePriority(v as "Normal" | "Urgent")
                    }
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Normal">Normal</SelectItem>
                      <SelectItem value="Urgent">Urgent</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-600">
                    Store / Outlet
                  </label>
                  <Select value={raiseStore} onValueChange={setRaiseStore}>
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Main Store">Main Store</SelectItem>
                      <SelectItem value="Outlet A">Outlet A</SelectItem>
                      <SelectItem value="Outlet B">Outlet B</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-3 text-xs text-slate-600">
                <p className="mt-1.5 flex justify-between gap-3">
                  <span className="text-slate-400">Preferred vendor</span>
                  <span className="font-medium text-slate-800">
                    {raiseTarget.vendorName}
                  </span>
                </p>
                <p className="mt-1.5 flex justify-between gap-3">
                  <span className="text-slate-400">Requested by</span>
                  <span className="font-medium text-slate-800">
                    {role === "store_manager"
                      ? "Store Manager"
                      : role === "store_keeper"
                      ? "Store Keeper"
                      : "Admin"}
                  </span>
                </p>
              </div>

              {raiseError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{raiseError}</span>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setRaiseTarget(null)}>
              Cancel
            </Button>
            <Button className="gap-1.5" onClick={submitRequest}>
              <Send className="h-4 w-4" /> Send to Purchase Manager
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-[60] w-full max-w-sm">
          <div
            className={cn(
              "flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-lg",
              toast.type === "success"
                ? "border-emerald-200 bg-white text-emerald-800"
                : "border-red-200 bg-white text-red-800"
            )}
            role="status"
          >
            {toast.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            )}
            <span className="flex-1">{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="rounded p-0.5 text-slate-400 hover:text-slate-700"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </RoleAccessGate>
  );
}
