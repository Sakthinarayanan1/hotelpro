"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRightLeft,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Info,
  PackageCheck,
  RotateCcw,
  X,
} from "lucide-react";
import type { StockOutlet, StockRequestItem } from "@/types";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { stockAt, useStockIssueStore } from "@/store/useStockIssueStore";
import { canPerform } from "@/lib/permissions";
import {
  ISSUE_STORES,
  approvedTotal,
  formatDateTime,
  formatQty,
  issuedTotal,
  requestIsIssuable,
  requestNeedsDecision,
  stockPriorityClass,
  stockRequestItemStatusClass,
  stockRequestStatusClass,
} from "@/lib/stock-issue-utils";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface IssueRequestDrawerProps {
  requestId: string | null;
  onClose: () => void;
  onToast: (type: "success" | "error", message: string) => void;
}

type Step = "review" | "transaction" | "done";

function ApprovedQtyInput({
  value,
  max,
  unit,
  disabled,
  onCommit,
}: {
  value: number;
  max: number;
  unit: string;
  disabled: boolean;
  onCommit: (qty: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(value > 0 ? String(value) : "");
  }, [value]);

  const commit = () => {
    const next = Number(draft);
    if (!Number.isFinite(next) || next < 0) {
      setDraft(value > 0 ? String(value) : "");
      return;
    }
    onCommit(next);
  };

  return (
    <div className="flex items-center justify-end gap-1.5">
      <Input
        type="number"
        min={0}
        max={max}
        step="any"
        value={draft}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
        className="h-8 w-24 text-right"
        aria-label={`Approved quantity (${unit})`}
      />
      <span className="w-8 text-left text-xs text-slate-400">{unit}</span>
    </div>
  );
}

export function IssueRequestDrawer({
  requestId,
  onClose,
  onToast,
}: IssueRequestDrawerProps) {
  const role = useCatalogueStore((s) => s.role);
  const itemsById = useCatalogueStore((s) => s.itemsById);
  const stockItems = useStockStore((s) => s.stockItems);

  const request = useStockIssueStore((s) =>
    requestId ? s.requests.find((r) => r.id === requestId) : undefined
  );
  const startReview = useStockIssueStore((s) => s.startReview);
  const setApprovedQty = useStockIssueStore((s) => s.setApprovedQty);
  const approveRequest = useStockIssueStore((s) => s.approveRequest);
  const finalizeApproval = useStockIssueStore((s) => s.finalizeApproval);
  const rejectItem = useStockIssueStore((s) => s.rejectItem);
  const rejectRequest = useStockIssueStore((s) => s.rejectRequest);
  const issueRequest = useStockIssueStore((s) => s.issueRequest);

  const canReview = canPerform(role, "stockIssue.review");
  const canIssue = canPerform(role, "stockIssue.issue");

  const [step, setStep] = useState<Step>("review");
  const [mode, setMode] = useState<"Issue" | "Transfer">("Issue");
  const [destinationStore, setDestinationStore] = useState<StockOutlet>("Outlet A");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<"request" | string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [result, setResult] = useState<{ code: string; status: string } | null>(null);

  useEffect(() => {
    if (!requestId) return;
    setStep("review");
    setMode("Issue");
    setQuantities({});
    setRemarks("");
    setError(null);
    setRejectTarget(null);
    setRejectReason("");
    setResult(null);
  }, [requestId]);

  useEffect(() => {
    if (!request) return;
    const timer = setTimeout(() => {
      if (request.status === "Pending" && canReview) {
        startReview(request.id, role);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [request?.id, request?.status, canReview, role, startReview]);

  const stockMap = useMemo(() => {
    const map: Record<string, (typeof stockItems)[number] | undefined> = {};
    stockItems.forEach((si) => (map[si.itemId] = si));
    return map;
  }, [stockItems]);

  const open = Boolean(requestId && request);

  const availableOf = (item: StockRequestItem) =>
    stockAt(stockMap[item.itemId], request?.sourceStore ?? "Main Store");

  const beginTransaction = (nextMode: "Issue" | "Transfer") => {
    if (!request) return;
    const next: Record<string, number> = {};
    request.items.forEach((item) => {
      if (item.status === "Rejected") return;
      next[item.itemId] = Math.max(0, item.approvedQty - item.issuedQty);
    });
    setMode(nextMode);
    setQuantities(next);
    setError(null);
    setStep("transaction");
  };

  const submitApproval = (kind: "all" | "partial") => {
    if (!request) return;
    setError(null);
    const outcome =
      kind === "all"
        ? approveRequest(request.id, role)
        : finalizeApproval(request.id, role);
    if (!outcome.ok) {
      setError(outcome.error ?? "Could not complete the approval.");
      return;
    }
    onToast(
      "success",
      kind === "all"
        ? `${request.code} approved. Available stock was capped automatically.`
        : `${request.code} review saved.`
    );
  };

  const commitRejection = () => {
    if (!request || !rejectTarget) return;
    setError(null);
    const outcome =
      rejectTarget === "request"
        ? rejectRequest(request.id, rejectReason, role)
        : rejectItem(request.id, rejectTarget, rejectReason, role);
    if (!outcome.ok) {
      setError(outcome.error ?? "Could not record the rejection.");
      return;
    }
    onToast("success", "Rejection recorded with reason.");
    setRejectTarget(null);
    setRejectReason("");
  };

  const confirmTransaction = () => {
    if (!request) return;
    setError(null);
    const qtyTotal = Object.values(quantities).reduce(
      (sum, value) => sum + (Number.isFinite(value) ? value : 0),
      0
    );
    if (qtyTotal <= 0) {
      setError("Enter an issue quantity for at least one product.");
      return;
    }
    const outcome = issueRequest(
      request.id,
      { mode, destinationStore: mode === "Transfer" ? destinationStore : undefined, quantities, remarks },
      role
    );
    if (!outcome.ok) {
      setError(outcome.error ?? "Could not post the transaction.");
      return;
    }
    setResult({ code: outcome.code ?? "", status: mode === "Transfer" ? "Transferred" : "Issued" });
    setStep("done");
    onToast(
      "success",
      mode === "Transfer"
        ? `Transfer ${outcome.code} completed. Stock moved between stores.`
        : `Issue ${outcome.code} recorded. Source stock updated.`
    );
  };

  const itemRejectLabel = (itemId: string) =>
    itemsById[itemId]?.name ?? itemId;

  const requestedTotal = request
    ? request.items.reduce((sum, item) => sum + item.requestedQty, 0)
    : 0;

  return (
    <AnimatePresence>
      {open && request && (
        <motion.div
          className="fixed inset-0 z-50 flex justify-end"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <button
            type="button"
            aria-label="Close request panel"
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={onClose}
          />
          <motion.aside
            className="relative z-10 flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "tween", duration: 0.24, ease: "easeOut" }}
            role="dialog"
            aria-modal="true"
            aria-label={`Stock request ${request.code}`}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-primary">
                    {request.code}
                  </span>
                  <Badge className={stockRequestStatusClass(request.status)}>
                    {request.status}
                  </Badge>
                  <Badge className={stockPriorityClass(request.priority)}>
                    {request.priority}
                  </Badge>
                  {request.issueNumber && (
                    <Badge variant="outline">{request.issueNumber}</Badge>
                  )}
                  {request.transferNumber && (
                    <Badge variant="outline">{request.transferNumber}</Badge>
                  )}
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  {request.type} · {request.department}
                  {request.type === "Store-to-Store Transfer Request" &&
                    request.destinationStore &&
                    ` · ${request.sourceStore} → ${request.destinationStore}`}
                </p>
              </div>
              <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5">
              {/* Info */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-slate-400">
                    Requested by
                  </p>
                  <p className="font-medium text-slate-800">{request.requestedBy}</p>
                  <p className="text-xs text-slate-500">{request.requesterRole}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-slate-400">
                    Department
                  </p>
                  <p className="font-medium text-slate-800">{request.department}</p>
                  <p className="text-xs text-slate-500">
                    From {request.sourceStore}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-slate-400">
                    Required date
                  </p>
                  <p className="font-medium text-slate-800">{request.requiredDate}</p>
                  <p className="text-xs text-slate-500">
                    Purpose: {request.purpose}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-slate-400">
                    Requested
                  </p>
                  <p className="font-medium text-slate-800">
                    {formatDateTime(request.requestDate)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-slate-400">
                    Products
                  </p>
                  <p className="font-medium text-slate-800">
                    {request.items.length} · {formatQty(requestedTotal)} qty
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-slate-400">
                    Approved / Issued
                  </p>
                  <p className="font-medium text-slate-800">
                    {formatQty(approvedTotal(request))} / {formatQty(issuedTotal(request))}
                  </p>
                </div>
                {request.notes && (
                  <div className="col-span-2 sm:col-span-3">
                    <p className="text-[10px] uppercase tracking-wide text-slate-400">
                      Purpose / Remarks
                    </p>
                    <p className="text-slate-700">{request.notes}</p>
                  </div>
                )}
                {request.rejectionReason && (
                  <div className="col-span-2 sm:col-span-3">
                    <p className="text-[10px] uppercase tracking-wide text-slate-400">
                      Rejection reason
                    </p>
                    <p className="text-red-700">{request.rejectionReason}</p>
                  </div>
                )}
              </div>

              {/* Verification table */}
              <div className="mt-5">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <ClipboardCheck className="h-4 w-4 text-primary" />
                    Product verification
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Stock in {request.sourceStore}
                  </p>
                </div>

                <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[620px] text-sm">
                    <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2 text-left font-medium">Product</th>
                        <th className="px-3 py-2 text-right font-medium">Available</th>
                        <th className="px-3 py-2 text-right font-medium">Requested</th>
                        <th className="px-3 py-2 text-right font-medium">Approved</th>
                        <th className="px-3 py-2 text-right font-medium">
                          {step === "transaction" ? "Issue Quantity" : "Issued"}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {request.items.map((item) => {
                        const catalogueItem = itemsById[item.itemId];
                        const available = availableOf(item);
                        const short = available < item.requestedQty;
                        const editable =
                          canReview &&
                          requestNeedsDecision(request.status) &&
                          item.status !== "Rejected";
                        const remaining = Math.max(0, item.approvedQty - item.issuedQty);
                        const qty = quantities[item.itemId] ?? 0;
                        return (
                          <tr
                            key={item.id}
                            className="border-t border-slate-100 align-top"
                          >
                            <td className="px-3 py-3">
                              <p className="font-medium text-slate-800">
                                {catalogueItem?.name ?? item.itemId}
                              </p>
                              <p className="text-xs text-slate-500">
                                {catalogueItem?.sku} · {item.unit}
                              </p>
                              <Badge
                                className={cn(
                                  "mt-1",
                                  stockRequestItemStatusClass(item.status)
                                )}
                              >
                                {item.status}
                              </Badge>
                              {item.rejectionReason && (
                                <p className="mt-1 max-w-[220px] text-[10px] text-red-600">
                                  {item.rejectionReason}
                                </p>
                              )}
                            </td>
                            <td className="px-3 py-3 text-right">
                              <span
                                className={cn(
                                  "font-medium",
                                  available <= 0
                                    ? "text-red-600"
                                    : short
                                    ? "text-amber-700"
                                    : "text-slate-700"
                                )}
                              >
                                {formatQty(available)} {item.unit}
                              </span>
                              {short && (
                                <Badge variant="destructive" className="ml-1">
                                  Short
                                </Badge>
                              )}
                            </td>
                            <td className="px-3 py-3 text-right text-slate-700">
                              {formatQty(item.requestedQty)} {item.unit}
                            </td>
                            <td className="px-3 py-3 text-right">
                              {editable ? (
                                <ApprovedQtyInput
                                  value={item.approvedQty}
                                  max={Math.min(item.requestedQty, available)}
                                  unit={item.unit}
                                  disabled={false}
                                  onCommit={(next) => {
                                    setError(null);
                                    const outcome = setApprovedQty(
                                      request.id,
                                      item.itemId,
                                      next
                                    );
                                    if (!outcome.ok) {
                                      setError(outcome.error ?? "Invalid quantity.");
                                    }
                                  }}
                                />
                              ) : (
                                <span className="font-medium text-slate-800">
                                  {formatQty(item.approvedQty)} {item.unit}
                                </span>
                              )}
                              {editable && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectTarget(item.itemId);
                                    setRejectReason("");
                                    setError(null);
                                  }}
                                  className="mt-1 text-[10px] font-medium text-red-600 hover:underline"
                                >
                                  Reject item
                                </button>
                              )}
                            </td>
                            <td className="px-3 py-3 text-right">
                              {step === "transaction" ? (
                                item.status === "Rejected" ? (
                                  <span className="text-xs text-slate-400">—</span>
                                ) : (
                                  <div className="flex flex-col items-end gap-1">
                                    <Input
                                      type="number"
                                      min={0}
                                      max={remaining}
                                      step="any"
                                      value={qty === 0 ? "" : qty}
                                      onChange={(e) =>
                                        setQuantities((current) => ({
                                          ...current,
                                          [item.itemId]: Number(e.target.value),
                                        }))
                                      }
                                      className="h-8 w-24 text-right"
                                      aria-label={`Issue quantity for ${catalogueItem?.name}`}
                                    />
                                    <span className="text-[10px] text-slate-400">
                                      of {formatQty(remaining)} approved
                                    </span>
                                    <span className="text-[10px] text-slate-500">
                                      {mode === "Transfer"
                                        ? `Destination after: ${formatQty(
                                            stockAt(
                                              stockMap[item.itemId],
                                              destinationStore
                                            ) + (Number.isFinite(qty) ? qty : 0)
                                          )} ${item.unit}`
                                        : `After issue: ${formatQty(
                                            Math.max(
                                              0,
                                              available - (Number.isFinite(qty) ? qty : 0)
                                            )
                                          )} ${item.unit}`}
                                    </span>
                                    {mode === "Transfer" && (
                                      <span className="text-[10px] text-slate-400">
                                        Source after:{" "}
                                        {formatQty(
                                          Math.max(
                                            0,
                                            available - (Number.isFinite(qty) ? qty : 0)
                                          )
                                        )}{" "}
                                        {item.unit}
                                      </span>
                                    )}
                                    {qty > available && (
                                      <span className="text-[10px] font-medium text-red-600">
                                        Exceeds available stock
                                      </span>
                                    )}
                                  </div>
                                )
                              ) : (
                                <span className="text-slate-700">
                                  {formatQty(item.issuedQty)} {item.unit}
                                  {item.issuedQty > 0 && (
                                    <span className="block text-[10px] text-slate-400">
                                      After issue:{" "}
                                      {formatQty(Math.max(0, available - item.issuedQty))}{" "}
                                      {item.unit}
                                    </span>
                                  )}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="mt-1.5 flex items-center gap-1 text-[11px] text-slate-500">
                  <Info className="h-3 w-3" /> Approval never changes stock. Stock is
                  deducted only when the issue or transfer is confirmed.
                </p>
              </div>

              {/* Rejection panel */}
              {rejectTarget && (
                <div className="mt-4 rounded-lg border border-red-200 bg-red-50/60 p-3">
                  <p className="text-xs font-medium text-red-800">
                    Reject{" "}
                    {rejectTarget === "request"
                      ? "the whole request"
                      : itemRejectLabel(rejectTarget)}{" "}
                    — a reason is required
                  </p>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <Input
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="e.g. Insufficient stock, allocation already issued"
                      className="bg-white"
                      aria-label="Rejection reason"
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={commitRejection}
                      >
                        Confirm rejection
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setRejectTarget(null);
                          setRejectReason("");
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* Transaction step */}
              {step === "transaction" && (
                <div className="mt-5 space-y-3 rounded-lg border border-slate-200 p-4">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => setMode("Issue")}
                      className={cn(
                        "flex flex-1 items-start gap-2 rounded-lg border p-3 text-left transition-colors",
                        mode === "Issue"
                          ? "border-primary bg-primary/5"
                          : "border-slate-200 hover:border-slate-300"
                      )}
                    >
                      <ArrowDownToLine className="mt-0.5 h-4 w-4 text-primary" />
                      <span>
                        <span className="block text-sm font-medium text-slate-900">
                          Issue Stock
                        </span>
                        <span className="text-xs text-slate-500">
                          Stock leaves the store for consumption.
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode("Transfer")}
                      className={cn(
                        "flex flex-1 items-start gap-2 rounded-lg border p-3 text-left transition-colors",
                        mode === "Transfer"
                          ? "border-primary bg-primary/5"
                          : "border-slate-200 hover:border-slate-300"
                      )}
                    >
                      <ArrowRightLeft className="mt-0.5 h-4 w-4 text-indigo-600" />
                      <span>
                        <span className="block text-sm font-medium text-slate-900">
                          Transfer Stock
                        </span>
                        <span className="text-xs text-slate-500">
                          Move stock to another store — total stock stays the same.
                        </span>
                      </span>
                    </button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Source Store</Label>
                      <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
                        {request.sourceStore}
                      </div>
                    </div>
                    {mode === "Transfer" ? (
                      <div className="space-y-1">
                        <Label className="text-xs">Destination Store</Label>
                        <Select
                          value={destinationStore}
                          onValueChange={(v) => setDestinationStore(v as StockOutlet)}
                        >
                          <SelectTrigger className="h-9">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {ISSUE_STORES.filter((s) => s !== request.sourceStore).map(
                              (store) => (
                                <SelectItem key={store} value={store}>
                                  {store}
                                </SelectItem>
                              )
                            )}
                          </SelectContent>
                        </Select>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <Label className="text-xs">Receiving Department</Label>
                        <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
                          {request.department}
                        </div>
                      </div>
                    )}
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">Remarks</Label>
                      <Input
                        value={remarks}
                        onChange={(e) => setRemarks(e.target.value)}
                        placeholder="Optional note for the ledger"
                      />
                    </div>
                  </div>

                  {mode === "Transfer" && (
                    <p className="rounded-md bg-indigo-50 px-3 py-2 text-[11px] text-indigo-800">
                      Internal transfer: {request.sourceStore} decreases and{" "}
                      {destinationStore} increases by the same quantity. Total hotel
                      stock is unchanged.
                    </p>
                  )}

                  <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <Button variant="outline" onClick={() => setStep("review")}>
                      Back to verification
                    </Button>
                    <Button className="gap-1.5" onClick={confirmTransaction}>
                      <PackageCheck className="h-4 w-4" />
                      {mode === "Transfer" ? "Confirm Transfer" : "Confirm Issue"}
                    </Button>
                  </div>
                </div>
              )}

              {/* Success */}
              {step === "done" && result && (
                <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 text-center">
                  <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                  <h3 className="mt-2 font-heading text-lg font-semibold text-emerald-900">
                    {result.status === "Transferred" ? "Transfer completed" : "Stock issued"}
                  </h3>
                  <p className="mt-1 text-sm text-emerald-800">
                    {result.code} · {request.code}
                  </p>
                  <p className="mt-2 text-xs text-emerald-700">
                    Stock ledger updated. {request.requestedBy} can now see the
                    updated status on this request.
                  </p>
                  <Button className="mt-4" variant="outline" onClick={onClose}>
                    Close
                  </Button>
                </div>
              )}

              {/* Audit trail */}
              <div className="mt-6">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Clock className="h-4 w-4 text-slate-400" /> Activity
                </h3>
                <ol className="mt-2 space-y-2 border-l border-slate-200 pl-4">
                  {[...request.auditTrail].reverse().map((entry) => (
                    <li key={entry.id} className="relative text-xs">
                      <span className="absolute -left-[21px] top-1 h-2 w-2 rounded-full bg-slate-300" />
                      <p className="font-medium text-slate-700">
                        {entry.action}{" "}
                        <span className="font-normal text-slate-400">
                          · {entry.by} ({entry.role})
                        </span>
                      </p>
                      {entry.details && (
                        <p className="text-slate-500">{entry.details}</p>
                      )}
                      <p className="text-[10px] text-slate-400">
                        {formatDateTime(entry.at)}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            {/* Footer actions */}
            {step === "review" && (
              <div className="border-t border-slate-200 bg-white px-5 py-3">
                {error && (
                  <div className="mb-2 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {canReview && requestNeedsDecision(request.status) && (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button
                      variant="ghost"
                      className="text-red-600 hover:text-red-700"
                      onClick={() => {
                        setRejectTarget("request");
                        setRejectReason("");
                      }}
                    >
                      Reject Request
                    </Button>
                    <Button variant="outline" onClick={() => submitApproval("partial")}>
                      <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Partially Approve
                    </Button>
                    <Button onClick={() => submitApproval("all")}>
                      <CheckCircle2 className="mr-1.5 h-4 w-4" /> Approve Request
                    </Button>
                  </div>
                )}

                {canIssue && requestIsIssuable(request.status) && (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <p className="mr-auto text-[11px] text-slate-500">
                      Next: choose Issue Stock or Transfer Stock
                    </p>
                    <Button variant="outline" onClick={() => beginTransaction("Transfer")}>
                      <ArrowRightLeft className="mr-1.5 h-4 w-4" /> Transfer
                    </Button>
                    <Button onClick={() => beginTransaction("Issue")}>
                      <PackageCheck className="mr-1.5 h-4 w-4" /> Issue Stock
                    </Button>
                  </div>
                )}

                {!canReview && !canIssue && (
                  <p className="text-center text-xs text-slate-500">
                    {request.status === "Rejected"
                      ? "This request was rejected. The reason is shown above."
                      : "You can track this request here. A Store Keeper or Store Manager verifies and issues the stock."}
                  </p>
                )}

                {canReview &&
                  canIssue &&
                  !requestNeedsDecision(request.status) &&
                  !requestIsIssuable(request.status) && (
                    <p className="text-center text-xs text-slate-500">
                      This request is closed. Stock movements are listed in the
                      transaction history.
                    </p>
                  )}
              </div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
