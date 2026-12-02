"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardList,
  PackageSearch,
  Pencil,
  Plus,
  ShoppingCart,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import type {
  ReplenishmentRequest,
  ReplenishmentRequestItem,
} from "@/types";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useReorderStore } from "@/store/useReorderStore";
import { canPerform } from "@/lib/permissions";
import {
  formatQty,
  reorderPriorityBadgeClass,
  replenishmentItemStatusBadgeClass,
  replenishmentStatusBadgeClass,
  requestTotalQty,
} from "@/lib/reorder-utils";
import { cn } from "@/lib/utils";
import { RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import { ItemImage } from "@/components/catalogue/ItemImage";
import { VendorCompareDialog } from "@/components/procurement/VendorCompareDialog";
import { CreateReorderPOsDialog } from "@/components/procurement/CreateReorderPOsDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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

type ActionDialogKind = "qty" | "remove" | "rejectItem" | "rejectRequest" | "addItem";

interface ActionDialogState {
  kind: ActionDialogKind;
  requestItemId?: string;
  itemName?: string;
}

interface FeedbackState {
  type: "success" | "error";
  message: string;
}

const WORKFLOW_STEPS = [
  "Pending Review",
  "Under Review",
  "Vendor Selection",
  "Ordered",
] as const;

function workflowStepIndex(status: ReplenishmentRequest["status"]): number {
  switch (status) {
    case "Pending Review":
      return 0;
    case "Under Review":
      return 1;
    case "Vendor Selection":
      return 2;
    case "Partially Ordered":
    case "Fully Ordered":
      return 3;
    default:
      return 0;
  }
}

export default function ReorderRequestDetailPage() {
  const params = useParams();
  const router = useRouter();
  const requestId = String(params.id);

  const role = useCatalogueStore((s) => s.role);
  const itemsById = useCatalogueStore((s) => s.itemsById);
  const items = useCatalogueStore((s) => s.items);
  const categories = useCatalogueStore((s) => s.categories);
  const vendors = useProcurementStore((s) => s.vendors);

  const request = useReorderStore((s) =>
    s.requests.find((r) => r.id === requestId)
  );
  const markUnderReview = useReorderStore((s) => s.markUnderReview);
  const updateItemQty = useReorderStore((s) => s.updateItemQty);
  const addItem = useReorderStore((s) => s.addItem);
  const removeItem = useReorderStore((s) => s.removeItem);
  const approveItem = useReorderStore((s) => s.approveItem);
  const rejectItem = useReorderStore((s) => s.rejectItem);
  const setItemVendor = useReorderStore((s) => s.setItemVendor);
  const applyVendorToAll = useReorderStore((s) => s.applyVendorToAll);
  const setRequestRemarks = useReorderStore((s) => s.setRequestRemarks);
  const rejectRequest = useReorderStore((s) => s.rejectRequest);

  const canReview = canPerform(role, "reorder.review");

  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [dialog, setDialog] = useState<ActionDialogState | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [qtyDraft, setQtyDraft] = useState("");
  const [addItemId, setAddItemId] = useState("");
  const [addQty, setAddQty] = useState("10");
  const [addRemarks, setAddRemarks] = useState("");
  const [compareItemId, setCompareItemId] = useState<string | null>(null);
  const [bulkVendorId, setBulkVendorId] = useState("");
  const [remarksDraft, setRemarksDraft] = useState("");
  const [poDialogOpen, setPoDialogOpen] = useState(false);

  useEffect(() => {
    setRemarksDraft(request?.reviewRemarks ?? "");
  }, [request?.id, request?.reviewRemarks]);

  const approvedItems = request?.items.filter((i) => i.status === "Approved") ?? [];
  const compareItem =
    request?.items.find((i) => i.id === compareItemId) ?? null;

  const vendorGroups = useMemo(() => {
    const map = new Map<string, ReplenishmentRequestItem[]>();
    for (const item of approvedItems) {
      if (!item.assignedVendorId) continue;
      const list = map.get(item.assignedVendorId) ?? [];
      list.push(item);
      map.set(item.assignedVendorId, list);
    }
    return Array.from(map.entries());
  }, [approvedItems]);

  if (!request) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <p className="text-slate-500">Reorder request not found.</p>
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => router.push("/procurement/requests")}
        >
          Back to Purchase Requests
        </Button>
      </div>
    );
  }

  const locked =
    request.status === "Fully Ordered" ||
    request.status === "Partially Ordered" ||
    request.status === "Rejected";
  const stepIndex = workflowStepIndex(request.status);
  const missingVendors = approvedItems.filter((i) => !i.assignedVendorId).length;

  const openDialog = (state: ActionDialogState) => {
    setDialog(state);
    setDialogError(null);
    setReason("");
    setAddItemId("");
    setAddQty("10");
    setAddRemarks("");
    setQtyDraft(
      String(
        request.items.find((i) => i.id === state.requestItemId)?.requestedQty ?? ""
      )
    );
  };

  const handleDialogSubmit = () => {
    if (!dialog) return;
    let result;
    switch (dialog.kind) {
      case "qty":
        result = updateItemQty(
          request.id,
          dialog.requestItemId!,
          Number(qtyDraft),
          reason,
          role
        );
        break;
      case "remove":
        result = removeItem(request.id, dialog.requestItemId!, reason, role);
        break;
      case "rejectItem":
        result = rejectItem(request.id, dialog.requestItemId!, reason, role);
        break;
      case "rejectRequest":
        result = rejectRequest(request.id, reason, role);
        break;
      case "addItem":
        result = addItem(
          request.id,
          {
            itemId: addItemId,
            requestedQty: Number(addQty),
            remarks: addRemarks,
            reason,
          },
          role
        );
        break;
      default:
        return;
    }
    if (!result.ok) {
      setDialogError(result.error ?? "Could not update the request.");
      return;
    }
    setFeedback({
      type: "success",
      message:
        dialog.kind === "rejectRequest"
          ? `${request.code} rejected. The rejection reason is retained for the store team.`
          : "Request updated and audit trail recorded.",
    });
    setDialog(null);
  };

  const handleRemarksSave = () => {
    const result = setRequestRemarks(request.id, remarksDraft, role);
    setFeedback(
      result.ok
        ? { type: "success", message: "Request remarks saved." }
        : { type: "error", message: result.error ?? "Could not save remarks." }
    );
  };

  const handleVendorChange = (item: ReplenishmentRequestItem, vendorId: string) => {
    const result = setItemVendor(request.id, item.id, vendorId, role);
    if (!result.ok) {
      setFeedback({ type: "error", message: result.error ?? "Could not assign vendor." });
    }
  };

  const handleApprove = (item: ReplenishmentRequestItem) => {
    const result = approveItem(request.id, item.id, role);
    setFeedback(
      result.ok
        ? {
            type: "success",
            message: "Item approved. Assign a vendor to build the purchase order.",
          }
        : { type: "error", message: result.error ?? "Could not approve item." }
    );
  };

  const handleBulkVendor = (vendorId: string) => {
    setBulkVendorId(vendorId);
    const result = applyVendorToAll(request.id, vendorId, role);
    if (result.ok) {
      const vendor = vendors.find((v) => v.id === vendorId);
      setFeedback({
        type: "success",
        message: `Vendor ${vendor?.name ?? ""} assigned to all reviewable items.`,
      });
    } else {
      setFeedback({ type: "error", message: result.error ?? "Could not assign vendor." });
    }
  };

  const dialogTitle = (() => {
    if (!dialog) return "";
    switch (dialog.kind) {
      case "qty":
        return `Edit Quantity · ${dialog.itemName ?? ""}`;
      case "remove":
        return `Remove Item · ${dialog.itemName ?? ""}`;
      case "rejectItem":
        return `Reject Item · ${dialog.itemName ?? ""}`;
      case "rejectRequest":
        return `Reject Request · ${request.code}`;
      case "addItem":
        return `Add Item to ${request.code}`;
    }
  })();

  return (
    <RoleAccessGate
      screen="P15"
      title="Reorder Request Detail"
      allowedRolesLabel="Purchase Manager, Store Manager, Store Keeper, Owner, Admin"
    >
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <Button variant="ghost" size="icon" onClick={() => router.back()}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-mono text-2xl font-semibold text-slate-900">
                  {request.code}
                </h2>
                <Badge className={replenishmentStatusBadgeClass(request.status)}>
                  {request.status}
                </Badge>
                <Badge className={reorderPriorityBadgeClass(request.priority)}>
                  {request.priority}
                </Badge>
              </div>
              <p className="text-sm text-slate-500">
                Raised by {request.requestedBy} for {request.store} on{" "}
                {request.requestedDate}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/procurement/requests">
              <Button variant="outline" size="sm" className="gap-1.5">
                <ClipboardList className="h-3.5 w-3.5" /> Purchase Requests
              </Button>
            </Link>
            <Link href="/stock/reorder">
              <Button variant="outline" size="sm" className="gap-1.5">
                <PackageSearch className="h-3.5 w-3.5" /> Store Reorder Screen
              </Button>
            </Link>
          </div>
        </div>

        {/* Workflow */}
        <Card>
          <CardContent className="py-4">
            <div className="flex flex-wrap items-center gap-2">
              {WORKFLOW_STEPS.map((step, index) => {
                const done = request.status !== "Rejected" && index <= stepIndex;
                return (
                  <div key={step} className="flex items-center gap-2">
                    <div
                      className={cn(
                        "flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold",
                        done
                          ? "bg-primary text-white"
                          : "bg-slate-100 text-slate-400"
                      )}
                    >
                      {done ? <Check className="h-3.5 w-3.5" /> : index + 1}
                    </div>
                    <span
                      className={cn(
                        "text-xs font-medium",
                        done ? "text-slate-900" : "text-slate-400"
                      )}
                    >
                      {step}
                    </span>
                    {index < WORKFLOW_STEPS.length - 1 && (
                      <span className="mx-1 hidden h-px w-8 bg-slate-200 sm:block" />
                    )}
                  </div>
                );
              })}
              {request.status === "Rejected" && (
                <Badge className="border-transparent bg-red-100 text-red-800">
                  Rejected — reason retained
                </Badge>
              )}
            </div>
            {request.rejectionReason && (
              <p className="mt-3 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-xs text-red-800">
                <span className="font-semibold">Rejection reason:</span>{" "}
                {request.rejectionReason}
              </p>
            )}
          </CardContent>
        </Card>

        {feedback && (
          <div
            className={cn(
              "flex items-start gap-2 rounded-lg border px-4 py-2.5 text-sm",
              feedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-800"
            )}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span className="flex-1">{feedback.message}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="rounded p-0.5 opacity-70 hover:opacity-100"
              aria-label="Dismiss message"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Summary */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Requested Items", value: request.items.length },
            {
              label: "Total Requested Qty",
              value: formatQty(requestTotalQty(request)),
            },
            {
              label: "Approved Items",
              value: `${approvedItems.length} / ${request.items.length}`,
            },
            {
              label: "Purchase Orders",
              value: request.purchaseOrderCodes?.length
                ? request.purchaseOrderCodes.join(", ")
                : "Not created",
            },
          ].map((stat) => (
            <Card key={stat.label}>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">{stat.label}</p>
                <p className="mt-1 text-lg font-semibold text-slate-900">
                  {stat.value}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Review controls */}
        {canReview && !locked && (
          <Card>
            <CardContent className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {request.status === "Pending Review" && (
                  <Button
                    size="sm"
                    onClick={() => {
                      const result = markUnderReview(request.id, role);
                      setFeedback(
                        result.ok
                          ? {
                              type: "success",
                              message: `${request.code} moved to Under Review.`,
                            }
                          : {
                              type: "error",
                              message: result.error ?? "Could not start review.",
                            }
                      );
                    }}
                  >
                    Start Review
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => openDialog({ kind: "addItem" })}
                >
                  <Plus className="h-3.5 w-3.5" /> Add Item
                </Button>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-slate-500">Assign all to</span>
                  <Select value={bulkVendorId} onValueChange={handleBulkVendor}>
                    <SelectTrigger className="h-8 w-[180px] text-xs">
                      <SelectValue placeholder="Choose vendor" />
                    </SelectTrigger>
                    <SelectContent>
                      {vendors
                        .filter((v) => v.active)
                        .map((vendor) => (
                          <SelectItem key={vendor.id} value={vendor.id}>
                            {vendor.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  className="gap-1.5 text-red-600 hover:text-red-700"
                  onClick={() => openDialog({ kind: "rejectRequest" })}
                >
                  <XCircle className="h-3.5 w-3.5" /> Reject Request
                </Button>
                <Button
                  size="sm"
                  className="gap-1.5"
                  disabled={approvedItems.length === 0 || missingVendors > 0}
                  onClick={() => setPoDialogOpen(true)}
                >
                  <ShoppingCart className="h-3.5 w-3.5" /> Create Purchase Order
                </Button>
              </div>
            </CardContent>
            {approvedItems.length > 0 && (
              <CardContent className="border-t border-slate-100 py-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span className="text-slate-400">Vendor groups:</span>
                  {vendorGroups.map(([vendorId, group]) => (
                    <Badge key={vendorId} variant="secondary" className="text-[10px]">
                      {vendors.find((v) => v.id === vendorId)?.name ?? vendorId} ·{" "}
                      {group.length} item{group.length === 1 ? "" : "s"}
                    </Badge>
                  ))}
                  {missingVendors > 0 && (
                    <span className="text-amber-700">
                      {missingVendors} approved item
                      {missingVendors === 1 ? "" : "s"} need a vendor
                    </span>
                  )}
                </div>
              </CardContent>
            )}
          </Card>
        )}

        {/* Items */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base">
              Requested Products ({request.items.length})
            </CardTitle>
            <p className="text-xs text-slate-500">
              {request.notes ?? "No requester notes."}
            </p>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1380px] text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5 text-left font-medium">Item</th>
                    <th className="px-3 py-2.5 text-left font-medium">Category</th>
                    <th className="px-3 py-2.5 text-right font-medium">Current Stock</th>
                    <th className="px-3 py-2.5 text-right font-medium">Reorder Level</th>
                    <th className="px-3 py-2.5 text-right font-medium">Requested Qty</th>
                    <th className="px-3 py-2.5 text-left font-medium">Base Unit</th>
                    <th className="px-3 py-2.5 text-left font-medium">Preferred Vendor</th>
                    <th className="px-3 py-2.5 text-left font-medium">Remarks</th>
                    <th className="px-3 py-2.5 text-left font-medium">Review</th>
                    <th className="px-3 py-2.5 text-left font-medium">Assigned Vendor</th>
                    <th className="px-3 py-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {request.items.map((ri) => {
                    const item = itemsById[ri.itemId];
                    const category = categories.find((c) => c.id === item?.categoryId);
                    const preferred = vendors.find((v) => v.id === ri.preferredVendorId);
                    const assigned = vendors.find((v) => v.id === ri.assignedVendorId);
                    return (
                      <tr
                        key={ri.id}
                        className={cn(
                          "border-t border-slate-100 align-top",
                          ri.status === "Rejected" && "bg-red-50/30"
                        )}
                      >
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2.5">
                            <ItemImage
                              src={item?.imageUrl}
                              name={item?.name}
                              size="sm"
                            />
                            <div>
                              <p className="font-medium text-slate-900">
                                {item?.name ?? ri.itemId}
                              </p>
                              <p className="text-xs text-slate-400">{item?.sku}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {category?.name ?? "—"}
                        </td>
                        <td className="px-3 py-3 text-right text-slate-700">
                          {formatQty(ri.currentStockAtRequest)}
                        </td>
                        <td className="px-3 py-3 text-right text-slate-700">
                          {formatQty(ri.reorderLevelAtRequest)}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <p className="font-semibold text-slate-900">
                            {formatQty(ri.requestedQty)}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {ri.requestedPacks} pack
                            {ri.requestedPacks === 1 ? "" : "s"}
                          </p>
                          {ri.originalRequestedQty !== undefined &&
                            ri.originalRequestedQty !== ri.requestedQty && (
                              <p className="text-[10px] text-amber-700">
                                was {formatQty(ri.originalRequestedQty)}
                              </p>
                            )}
                          {ri.lastQuantityChange && (
                            <p
                              className="max-w-[150px] text-[10px] text-slate-400"
                              title={ri.lastQuantityChange.reason}
                            >
                              {ri.lastQuantityChange.reason}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {item?.baseUnit ?? "—"}
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {preferred?.name ?? "—"}
                        </td>
                        <td className="max-w-[180px] px-3 py-3 text-xs text-slate-500">
                          {ri.remarks ?? "—"}
                        </td>
                        <td className="px-3 py-3">
                          <Badge
                            className={replenishmentItemStatusBadgeClass(ri.status)}
                          >
                            {ri.status}
                          </Badge>
                          {ri.rejectionReason && (
                            <p className="mt-1 max-w-[170px] text-[10px] text-red-600">
                              {ri.rejectionReason}
                            </p>
                          )}
                          {ri.orderedQty !== undefined && (
                            <p className="mt-1 text-[10px] text-violet-700">
                              Ordered {formatQty(ri.orderedPacks ?? 0)} packs
                              {ri.poCode ? ` · ${ri.poCode}` : ""}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {canReview && !locked && ri.status !== "Rejected" ? (
                            <div className="w-[170px] space-y-1">
                              <Select
                                value={ri.assignedVendorId}
                                onValueChange={(vendorId) =>
                                  handleVendorChange(ri, vendorId)
                                }
                              >
                                <SelectTrigger className="h-8 text-xs">
                                  <SelectValue placeholder="Select vendor" />
                                </SelectTrigger>
                                <SelectContent>
                                  {vendors
                                    .filter((v) => v.active)
                                    .map((vendor) => (
                                      <SelectItem key={vendor.id} value={vendor.id}>
                                        {vendor.name}
                                      </SelectItem>
                                    ))}
                                </SelectContent>
                              </Select>
                              <button
                                type="button"
                                className="text-[10px] font-medium text-primary hover:underline"
                                onClick={() => setCompareItemId(ri.id)}
                              >
                                Compare vendors
                              </button>
                            </div>
                          ) : (
                            <div>
                              <p className="text-sm text-slate-700">
                                {assigned?.name ?? "Not assigned"}
                              </p>
                              {assigned && (
                                <p className="text-[10px] text-slate-400">
                                  {assigned.paymentTerms}
                                </p>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {canReview && !locked ? (
                            <div className="flex flex-wrap items-center justify-end gap-1">
                              {ri.status !== "Approved" && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  title="Approve item"
                                  aria-label={`Approve ${item?.name ?? "item"}`}
                                  onClick={() => handleApprove(ri)}
                                >
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                </Button>
                              )}
                              {ri.status !== "Rejected" && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  title="Reject item"
                                  aria-label={`Reject ${item?.name ?? "item"}`}
                                  onClick={() =>
                                    openDialog({
                                      kind: "rejectItem",
                                      requestItemId: ri.id,
                                      itemName: item?.name,
                                    })
                                  }
                                >
                                  <X className="h-3.5 w-3.5 text-red-500" />
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                title="Edit quantity"
                                aria-label={`Edit quantity for ${item?.name ?? "item"}`}
                                onClick={() =>
                                  openDialog({
                                    kind: "qty",
                                    requestItemId: ri.id,
                                    itemName: item?.name,
                                  })
                                }
                              >
                                <Pencil className="h-3.5 w-3.5 text-slate-500" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                title="Remove item"
                                aria-label={`Remove ${item?.name ?? "item"}`}
                                onClick={() =>
                                  openDialog({
                                    kind: "remove",
                                    requestItemId: ri.id,
                                    itemName: item?.name,
                                  })
                                }
                              >
                                <Trash2 className="h-3.5 w-3.5 text-slate-400" />
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">View only</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Request remarks + linked POs */}
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Request Remarks</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {canReview && !locked ? (
                <>
                  <textarea
                    value={remarksDraft}
                    onChange={(e) => setRemarksDraft(e.target.value)}
                    rows={3}
                    placeholder="Add a note for the store team and procurement record..."
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <div className="flex justify-end">
                    <Button size="sm" onClick={handleRemarksSave}>
                      Save Remarks
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-sm text-slate-600">
                  {request.reviewRemarks ?? "No request-level remarks."}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Order Links</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="flex justify-between gap-3">
                <span className="text-slate-400">Requesting store</span>
                <span className="font-medium text-slate-800">{request.store}</span>
              </p>
              <p className="flex justify-between gap-3">
                <span className="text-slate-400">Priority</span>
                <span className="font-medium text-slate-800">{request.priority}</span>
              </p>
              <p className="flex justify-between gap-3">
                <span className="text-slate-400">Requisition</span>
                <span className="font-mono text-xs font-medium text-slate-800">
                  {request.requisitionCode ?? "—"}
                </span>
              </p>
              <p className="flex justify-between gap-3">
                <span className="text-slate-400">Purchase Orders</span>
                <span className="text-right font-medium text-slate-800">
                  {request.purchaseOrderCodes?.length ? (
                    <span className="flex flex-wrap justify-end gap-1.5">
                      {request.purchaseOrderCodes.map((code, index) => {
                        const id = request.purchaseOrderIds?.[index];
                        return id ? (
                          <Link
                            key={`${code}-${id}`}
                            href={`/procurement/orders/${id}`}
                            className="font-mono text-xs text-primary hover:underline"
                          >
                            {code}
                          </Link>
                        ) : (
                          <span key={code} className="font-mono text-xs">
                            {code}
                          </span>
                        );
                      })}
                    </span>
                  ) : (
                    "—"
                  )}
                </span>
              </p>
              {request.reviewedBy && (
                <p className="flex justify-between gap-3">
                  <span className="text-slate-400">Reviewed by</span>
                  <span className="font-medium text-slate-800">
                    {request.reviewedBy}
                  </span>
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Audit trail */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Audit Trail</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {[...request.audit]
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-col gap-0.5 border-b border-slate-50 pb-2 text-xs last:border-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                >
                  <div>
                    <p className="font-medium text-slate-800">{entry.action}</p>
                    <p className="text-slate-500">{entry.detail}</p>
                  </div>
                  <p className="shrink-0 text-[10px] text-slate-400">
                    {entry.actor} · {new Date(entry.createdAt).toLocaleString()}
                  </p>
                </div>
              ))}
          </CardContent>
        </Card>
      </div>

      {/* Action dialog */}
      <Dialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{dialogTitle}</DialogTitle>
            <DialogDescription>
              {dialog?.kind === "qty" &&
                "Change the requested quantity. A reason is recorded in the audit trail."}
              {dialog?.kind === "remove" &&
                "Remove this product from the request. A reason is required."}
              {dialog?.kind === "rejectItem" &&
                "Reject this item. The store team will see the reason."}
              {dialog?.kind === "rejectRequest" &&
                "Rejecting closes the request and retains the reason for the requester."}
              {dialog?.kind === "addItem" &&
                `Add a catalogue product to ${request.code}. An audit reason is required.`}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {dialog?.kind === "qty" && (
              <div className="space-y-1.5">
                <Label htmlFor="edit-qty">New Quantity</Label>
                <Input
                  id="edit-qty"
                  type="number"
                  min="0.01"
                  step="any"
                  value={qtyDraft}
                  onChange={(e) => setQtyDraft(e.target.value)}
                />
              </div>
            )}

            {dialog?.kind === "addItem" && (
              <>
                <div className="space-y-1.5">
                  <Label>Catalogue Product</Label>
                  <Select value={addItemId} onValueChange={setAddItemId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select product" />
                    </SelectTrigger>
                    <SelectContent>
                      {items
                        .filter(
                          (item) =>
                            !item.hidden &&
                            !request.items.some((ri) => ri.itemId === item.id)
                        )
                        .slice(0, 80)
                        .map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.name} ({item.baseUnit})
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="add-qty">
                    Quantity
                    {addItemId
                      ? ` (${itemsById[addItemId]?.baseUnit ?? "units"})`
                      : ""}
                  </Label>
                  <Input
                    id="add-qty"
                    type="number"
                    min="0.01"
                    step="any"
                    value={addQty}
                    onChange={(e) => setAddQty(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="add-remarks">Item Remarks (optional)</Label>
                  <Input
                    id="add-remarks"
                    value={addRemarks}
                    onChange={(e) => setAddRemarks(e.target.value)}
                    placeholder="Why is this item needed?"
                  />
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="action-reason">
                {dialog?.kind === "qty" || dialog?.kind === "addItem"
                  ? "Audit Reason"
                  : "Reason"}
              </Label>
              <Input
                id="action-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  dialog?.kind === "qty"
                    ? "e.g., Covers forecast increased for the weekend"
                    : dialog?.kind === "addItem"
                    ? "e.g., Missed item from the original store request"
                    : "Explain the decision..."
                }
              />
            </div>

            {dialogError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{dialogError}</span>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              variant={dialog?.kind === "rejectRequest" ? "destructive" : "default"}
              disabled={!reason.trim() || (dialog?.kind === "addItem" && !addItemId)}
              onClick={handleDialogSubmit}
            >
              {dialog?.kind === "rejectRequest" ? "Confirm Reject" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <VendorCompareDialog
        open={Boolean(compareItem)}
        onOpenChange={(open) => {
          if (!open) setCompareItemId(null);
        }}
        request={request}
        requestItem={compareItem}
        onSelect={(vendorId) => {
          if (compareItem) handleVendorChange(compareItem, vendorId);
        }}
      />

      <CreateReorderPOsDialog
        open={poDialogOpen}
        onOpenChange={setPoDialogOpen}
        request={request}
      />
    </RoleAccessGate>
  );
}

