"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  PackageCheck,
  ShoppingCart,
  Truck,
} from "lucide-react";
import type { ReplenishmentRequest } from "@/types";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useReorderStore } from "@/store/useReorderStore";
import { formatINR } from "@/lib/procurement-utils";
import { formatQty } from "@/lib/reorder-utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface CreateReorderPOsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  request: ReplenishmentRequest;
}

interface DraftLine {
  requestItemId: string;
  itemName: string;
  baseUnit: string;
  qtyBase: number;
  packs: number;
  packLabel: string;
  unitPrice: number;
  lineTotal: number;
  remarks?: string;
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Vendor-grouped PO preview with a final confirmation step. Uses the existing
 * requisition + PO generator so generated orders appear in the PO module.
 */
export function CreateReorderPOsDialog({
  open,
  onOpenChange,
  request,
}: CreateReorderPOsDialogProps) {
  const role = useCatalogueStore((s) => s.role);
  const itemsById = useCatalogueStore((s) => s.itemsById);
  const vendors = useProcurementStore((s) => s.vendors);
  const vendorPrices = useProcurementStore((s) => s.vendorPrices);
  const placeOrders = useReorderStore((s) => s.placeOrders);

  const [stage, setStage] = useState<"configure" | "confirm" | "success">("configure");
  const [deliveryDate, setDeliveryDate] = useState(addDays(new Date().toISOString().slice(0, 10), 7));
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ codes: string[]; ids: string[] } | null>(null);

  useEffect(() => {
    if (!open) return;
    setStage("configure");
    setNotes("");
    setError(null);
    setBusy(false);
    setResult(null);
    setDeliveryDate(addDays(new Date().toISOString().slice(0, 10), 7));
  }, [open]);

  const approvedItems = request.items.filter((i) => i.status === "Approved");

  const groups = useMemo(() => {
    const map = new Map<string, DraftLine[]>();
    for (const ri of approvedItems) {
      if (!ri.assignedVendorId) continue;
      const item = itemsById[ri.itemId];
      const pack = item?.packs.find((p) => p.id === ri.packId) ?? item?.packs[0];
      if (!item || !pack) continue;
      const factor = pack.factor > 0 ? pack.factor : 1;
      const qtyBase = ri.approvedQty ?? ri.requestedQty;
      const packs = Math.max(1, Math.ceil(qtyBase / factor));
      const mapped = vendorPrices.find(
        (vp) =>
          vp.vendorId === ri.assignedVendorId &&
          vp.itemId === ri.itemId &&
          vp.packId === pack.id
      );
      const unitPrice =
        mapped?.unitPrice ??
        Math.round((item.avgCost || item.lastCost || 10) * factor * 100) / 100;
      const list = map.get(ri.assignedVendorId) ?? [];
      list.push({
        requestItemId: ri.id,
        itemName: item.name,
        baseUnit: item.baseUnit,
        qtyBase,
        packs,
        packLabel: `${pack.brand} · ${pack.packSize}`,
        unitPrice,
        lineTotal: Math.round(packs * unitPrice * 100) / 100,
        remarks: ri.remarks,
      });
      map.set(ri.assignedVendorId, list);
    }
    return Array.from(map.entries()).map(([vendorId, lines]) => {
      const vendor = vendors.find((v) => v.id === vendorId);
      return {
        vendorId,
        vendorName: vendor?.name ?? vendorId,
        paymentTerms: vendor?.paymentTerms ?? "Net 30",
        lines,
        subtotal: Math.round(lines.reduce((sum, l) => sum + l.lineTotal, 0) * 100) / 100,
      };
    });
  }, [approvedItems, itemsById, vendorPrices, vendors]);

  const missingVendorCount = approvedItems.filter((i) => !i.assignedVendorId).length;
  const pendingReviewCount = request.items.filter(
    (i) => i.status === "Pending"
  ).length;
  const total = Math.round(groups.reduce((sum, g) => sum + g.subtotal, 0) * 100) / 100;
  const totalPacks = groups.reduce(
    (sum, g) => sum + g.lines.reduce((s, l) => s + l.packs, 0),
    0
  );

  const handlePlace = () => {
    setBusy(true);
    setError(null);
    const res = placeOrders(
      request.id,
      { expectedDeliveryDate: deliveryDate, notes },
      role
    );
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Could not place the Purchase Orders.");
      setStage("configure");
      return;
    }
    setResult({
      codes: res.code ? res.code.split(", ") : [],
      ids: res.ids ?? [],
    });
    setStage("success");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            <ShoppingCart className="h-4 w-4 text-primary" />
            {stage === "success" ? "Purchase Orders Placed" : "Create Purchase Orders"}
            <Badge variant="outline" className="font-mono">
              {request.code}
            </Badge>
          </DialogTitle>
          <DialogDescription>
            {stage === "configure"
              ? "Approved items are grouped by vendor. Each vendor receives its own PO."
              : stage === "confirm"
              ? "Final confirmation — review the orders that will be placed."
              : "The request status and requester notification have been updated."}
          </DialogDescription>
        </DialogHeader>

        {stage === "success" && result ? (
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-6 text-center">
              <CheckCircle2 className="h-10 w-10 text-emerald-600" />
              <p className="text-base font-semibold text-emerald-900">
                {result.codes.length} Purchase Order{result.codes.length === 1 ? "" : "s"} placed
              </p>
              <p className="font-mono text-sm text-emerald-800">
                {result.codes.join(", ")}
              </p>
              <p className="max-w-md text-xs text-emerald-700">
                {request.requestedBy} ({request.store}) has been notified. Stock
                will increase only when goods are received in P4.
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 p-4 text-sm text-slate-600">
              <p className="flex justify-between gap-3">
                <span className="text-slate-400">Request status</span>
                <span className="font-medium text-slate-900">{request.status}</span>
              </p>
              <p className="mt-1.5 flex justify-between gap-3">
                <span className="text-slate-400">Expected delivery</span>
                <span className="font-medium text-slate-900">{deliveryDate}</span>
              </p>
              <p className="mt-1.5 flex justify-between gap-3">
                <span className="text-slate-400">Requisition</span>
                <span className="font-mono text-xs font-medium text-slate-900">
                  {request.requisitionCode ?? "—"}
                </span>
              </p>
            </div>
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Done
              </Button>
              <Link href="/procurement/orders">
                <Button variant="outline" className="gap-1.5">
                  <FileText className="h-4 w-4" /> All Purchase Orders
                </Button>
              </Link>
              {result.ids[0] && (
                <Link href={`/procurement/orders/${result.ids[0]}`}>
                  <Button className="gap-1.5">
                    <Truck className="h-4 w-4" /> Open First PO
                  </Button>
                </Link>
              )}
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-100 p-3">
                <p className="text-xs text-slate-500">Purchase Orders</p>
                <p className="mt-1 text-xl font-semibold text-slate-900">
                  {groups.length}
                </p>
              </div>
              <div className="rounded-lg border border-slate-100 p-3">
                <p className="text-xs text-slate-500">Approved Items</p>
                <p className="mt-1 text-xl font-semibold text-slate-900">
                  {approvedItems.length}
                </p>
                <p className="text-[11px] text-slate-400">{totalPacks} packs total</p>
              </div>
              <div className="rounded-lg border border-slate-100 p-3">
                <p className="text-xs text-slate-500">Estimated Total</p>
                <p className="mt-1 text-xl font-semibold text-slate-900">
                  {formatINR(total)}
                </p>
              </div>
            </div>

            {missingVendorCount > 0 && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {missingVendorCount} approved item
                  {missingVendorCount === 1 ? "" : "s"} still need a vendor before
                  POs can be created.
                </span>
              </div>
            )}

            {pendingReviewCount > 0 && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Approve or reject the remaining {pendingReviewCount} item
                  {pendingReviewCount === 1 ? "" : "s"} before creating purchase
                  orders.
                </span>
              </div>
            )}

            {groups.length === 0 ? (
              <div className="rounded-lg border border-slate-200 py-10 text-center text-sm text-slate-400">
                Approve items and assign vendors to build the order summary.
              </div>
            ) : (
              <div className="max-h-[42vh] space-y-3 overflow-auto pr-1">
                {groups.map((group) => (
                  <div
                    key={group.vendorId}
                    className="rounded-lg border border-slate-200"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-3 py-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {group.vendorName}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {group.lines.length} item
                          {group.lines.length === 1 ? "" : "s"} ·{" "}
                          {group.paymentTerms}
                        </p>
                      </div>
                      <p className="text-sm font-semibold text-slate-900">
                        {formatINR(group.subtotal)}
                      </p>
                    </div>
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-[11px] text-slate-400">
                          <th className="px-3 pt-2 font-medium">Product</th>
                          <th className="px-3 pt-2 text-right font-medium">Qty</th>
                          <th className="px-3 pt-2 text-right font-medium">Unit Price</th>
                          <th className="px-3 pt-2 text-right font-medium">Line Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.lines.map((line) => (
                          <tr key={line.requestItemId}>
                            <td className="px-3 py-1.5">
                              <p className="font-medium text-slate-800">
                                {line.itemName}
                              </p>
                              <p className="text-[10px] text-slate-400">
                                {line.packLabel}
                              </p>
                            </td>
                            <td className="px-3 py-1.5 text-right text-slate-700">
                              <p>{formatQty(line.packs)} packs</p>
                              <p className="text-[10px] text-slate-400">
                                {formatQty(line.qtyBase)} {line.baseUnit}
                              </p>
                            </td>
                            <td className="px-3 py-1.5 text-right text-slate-700">
                              {formatINR(line.unitPrice)}
                            </td>
                            <td className="px-3 py-1.5 text-right font-medium text-slate-900">
                              {formatINR(line.lineTotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="reorder-delivery">Expected Delivery Date</Label>
                <Input
                  id="reorder-delivery"
                  type="date"
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reorder-po-notes">PO Notes (optional)</Label>
                <Input
                  id="reorder-po-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Delivery instructions or supplier note..."
                />
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {stage === "confirm" && (
              <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50/60 p-3 text-xs text-blue-950">
                <p className="font-semibold">Final confirmation</p>
                <p>
                  {groups.length} separate purchase order
                  {groups.length === 1 ? "" : "s"} will be placed with{" "}
                  {groups.length} vendor{groups.length === 1 ? "" : "s"}, linked
                  to {request.code}, for {formatINR(total)}. The requester will be
                  notified and the request will move to{" "}
                  {request.items.some((i) => i.status === "Rejected")
                    ? "Partially Ordered"
                    : "Fully Ordered"}
                  .
                </p>
                <p className="flex items-center gap-1.5 text-blue-800">
                  <PackageCheck className="h-3.5 w-3.5" /> Delivery{" "}
                  {deliveryDate || "not set"}
                </p>
              </div>
            )}

            <DialogFooter className="gap-2">
              {stage === "confirm" ? (
                <>
                  <Button
                    variant="ghost"
                    className="gap-1.5"
                    onClick={() => setStage("configure")}
                    disabled={busy}
                  >
                    <ArrowLeft className="h-4 w-4" /> Back
                  </Button>
                  <Button
                    className="gap-1.5"
                    onClick={handlePlace}
                    disabled={busy || !deliveryDate || groups.length === 0}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {busy
                      ? "Placing..."
                      : `Confirm & Place ${groups.length} PO${groups.length === 1 ? "" : "s"}`}
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="outline" onClick={() => onOpenChange(false)}>
                    Cancel
                  </Button>
                  <Button
                    className="gap-1.5"
                    disabled={
                      groups.length === 0 ||
                      missingVendorCount > 0 ||
                      pendingReviewCount > 0 ||
                      !deliveryDate
                    }
                    onClick={() => {
                      setError(null);
                      setStage("confirm");
                    }}
                  >
                    Review Purchase Orders
                  </Button>
                </>
              )}
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
