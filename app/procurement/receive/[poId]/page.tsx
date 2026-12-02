"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  ClipboardCheck,
  Minus,
  Plus,
  Save,
  ShieldCheck,
  Truck,
} from "lucide-react";
import {
  useProcurementStore,
  type ReceiptDraft,
} from "@/store/useProcurementStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import {
  formatINR,
  inspectionStatusBadgeClass,
  poStatusBadgeClass,
  ROLE_PERMISSIONS,
  round2,
} from "@/lib/procurement-utils";
import { cn, formatNumber } from "@/lib/utils";
import { RoleAccessGate, ReadOnlyRoleNotice } from "@/components/procurement/RoleAccessCard";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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
import {
  DamageReason,
  InspectionStatus,
  PurchaseOrder,
  PurchaseOrderItem,
} from "@/types/procurement";

const DAMAGE_REASONS: DamageReason[] = [
  "Broken",
  "Expired",
  "Packaging Damaged",
  "Spoiled",
  "Quality Issue",
  "Other",
];

const TABLE_COLUMNS = 15;

interface LineDraft {
  receivedQty: string;
  damagedQty: string;
  unitPrice: string;
  damageReason: string;
  damageRemarks: string;
  damagePhotoName: string;
  inspectionRemarks: string;
  remarks: string;
  isSubstituted: boolean;
  substitutedBrand: string;
  substitutedPackId: string;
  substitutionReason: string;
  /** Previously received qty when this screen was opened — guards against duplicate submissions. */
  expectedPreviouslyReceivedQty: number;
}

interface ReceiptConfirmation {
  code: string;
  poNumber: string;
  vendorName: string;
  productCount: number;
  receivedQty: number;
  damagedQty: number;
  acceptedQty: number;
  acceptedValue: number;
  receivedDate: string;
  inspectionStatus: InspectionStatus;
}

function defaultDraft(line: PurchaseOrderItem): LineDraft {
  const remaining = Math.max(0, round2(line.orderedQty - line.receivedQty));
  return {
    receivedQty: remaining > 0 ? String(remaining) : "0",
    damagedQty: "0",
    unitPrice: line.unitPrice > 0 ? String(line.unitPrice) : "",
    damageReason: "",
    damageRemarks: "",
    damagePhotoName: "",
    inspectionRemarks: "",
    remarks: "",
    isSubstituted: false,
    substitutedBrand: "",
    substitutedPackId: "",
    substitutionReason: "",
    expectedPreviouslyReceivedQty: line.receivedQty,
  };
}

function buildDrafts(
  order: PurchaseOrder | undefined,
  saved?: ReceiptDraft
): Record<string, LineDraft> {
  const drafts: Record<string, LineDraft> = {};
  if (!order) return drafts;

  const itemsById = useCatalogueStore.getState().itemsById;

  for (const line of order.items) {
    const base = defaultDraft(line);
    const savedLine = saved?.lines.find((l) => l.poItemId === line.id);
    if (!savedLine) {
      drafts[line.id] = base;
      continue;
    }

    const item = itemsById[line.itemId];
    const savedPack = item?.packs.find(
      (p) =>
        p.brand === savedLine.substitutedBrand && p.packSize === savedLine.substitutedPackSize
    );

    drafts[line.id] = {
      ...base,
      receivedQty: String(savedLine.receivedQty ?? 0),
      damagedQty: String(savedLine.damagedQty ?? 0),
      unitPrice:
        savedLine.receivedUnitPrice > 0
          ? String(savedLine.receivedUnitPrice)
          : base.unitPrice,
      damageReason: savedLine.damageReason ?? "",
      damageRemarks: savedLine.damageRemarks ?? "",
      damagePhotoName: savedLine.damagePhotoName ?? "",
      inspectionRemarks: savedLine.inspectionRemarks ?? "",
      remarks: savedLine.remarks ?? "",
      isSubstituted: Boolean(savedLine.isSubstituted),
      substitutedBrand: savedLine.substitutedBrand ?? "",
      substitutedPackId: savedPack?.id ?? "",
      substitutionReason: savedLine.substitutionReason ?? "",
    };
  }

  return drafts;
}

export default function ReceivePurchaseOrderPage() {
  const params = useParams();
  const router = useRouter();
  const poId = String(params.poId);

  const {
    purchaseOrders,
    vendors,
    purchaseRequests,
    receivePurchaseOrder,
    saveReceiptDraft,
  } = useProcurementStore();
  const { itemsById, role } = useCatalogueStore();

  const order = purchaseOrders.find((po) => po.id === poId);
  const vendor = order ? vendors.find((v) => v.id === order.vendorId) : undefined;
  const requisition = order?.requestId
    ? purchaseRequests.find((r) => r.id === order.requestId)
    : undefined;

  const savedDraft = useProcurementStore.getState().receiptDrafts.find((d) => d.poId === poId);

  const [drafts, setDrafts] = useState<Record<string, LineDraft>>(() =>
    buildDrafts(order, savedDraft)
  );
  const [receivedDate, setReceivedDate] = useState(savedDraft?.receivedDate ?? "");
  const [challanNumber, setChallanNumber] = useState(savedDraft?.challanNumber ?? "");
  const [notes, setNotes] = useState(savedDraft?.notes ?? "");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(
    savedDraft
      ? {
          type: "success",
          message: `Draft restored — saved ${savedDraft.savedAt.slice(0, 10)} by ${savedDraft.savedBy}. No stock has moved yet.`,
        }
      : null
  );
  const [confirmation, setConfirmation] = useState<ReceiptConfirmation | null>(null);

  useEffect(() => {
    if (!receivedDate) setReceivedDate(new Date().toISOString().slice(0, 10));
  }, [receivedDate]);

  const canReceive = ROLE_PERMISSIONS.canReceiveGoods(role);

  const updateDraft = (line: PurchaseOrderItem, patch: Partial<LineDraft>) =>
    setDrafts((prev) => ({
      ...prev,
      [line.id]: { ...defaultDraft(line), ...prev[line.id], ...patch },
    }));

  const lineViews = (order?.items ?? []).map((line) => {
    const item = itemsById[line.itemId];
    const pack = item?.packs.find((p) => p.id === line.packId);
    const draft = drafts[line.id] ?? defaultDraft(line);
    const remaining = Math.max(0, round2(line.orderedQty - line.receivedQty));
    const parsedQty = Number(draft.receivedQty);
    const qty = Number.isFinite(parsedQty) ? parsedQty : 0;
    const parsedDamaged = Number(draft.damagedQty);
    const damagedRaw = Number.isFinite(parsedDamaged) ? parsedDamaged : 0;
    const damaged = round2(Math.min(Math.max(0, damagedRaw), Math.max(0, qty)));
    const accepted = round2(Math.max(0, qty - damaged));
    const rejected = round2(Math.max(0, qty - accepted));
    const parsedPrice = Number(draft.unitPrice);
    const price = Number.isFinite(parsedPrice) ? parsedPrice : 0;
    const receivedValue = round2(qty * price);
    const damagedValue = round2(damaged * price);
    const subPack = item?.packs.find((p) => p.id === draft.substitutedPackId);
    const inspectionStatus: InspectionStatus =
      qty <= 0
        ? "Pending Inspection"
        : damaged <= 0
        ? "Accepted"
        : accepted <= 0
        ? "Rejected"
        : "Partially Accepted";

    return {
      line,
      item,
      pack,
      draft,
      remaining,
      qty,
      damaged,
      accepted,
      rejected,
      price,
      receivedValue,
      damagedValue,
      acceptedValue: round2(accepted * price),
      /** accepted quantity beyond the outstanding PO balance */
      excess: round2(accepted - remaining),
      /** physically received beyond the outstanding PO balance */
      physicalExcess: round2(qty - remaining),
      isComplete: line.receivedQty >= line.orderedQty,
      subPack,
      name: item?.name ?? line.itemId,
      inspectionStatus,
    };
  });

  const activeViews = lineViews.filter((v) => v.qty > 0);

  const validationErrors: string[] = [];
  if (!receivedDate) validationErrors.push("Enter the receipt date.");
  if (activeViews.length === 0) {
    validationErrors.push("Enter a received quantity for at least one product.");
  }
  for (const view of lineViews) {
    if (view.qty === 0) continue;
    if (view.qty < 0) {
      validationErrors.push(`${view.name}: received quantity cannot be negative.`);
      continue;
    }
    if (view.damaged > view.qty + 0.0001) {
      validationErrors.push(`${view.name}: damaged quantity cannot exceed the received quantity.`);
    }
    if (!(view.price > 0)) {
      validationErrors.push(`${view.name}: actual unit price must be greater than zero.`);
    }
    if (view.damaged > 0 && !view.draft.damageReason) {
      validationErrors.push(`${view.name}: select a damage reason.`);
    }
    if (view.draft.damageReason === "Other" && !view.draft.damageRemarks.trim()) {
      validationErrors.push(`${view.name}: describe the damage in the damage remarks.`);
    }
    if (view.accepted <= 0 && view.damaged > 0 && !view.draft.inspectionRemarks.trim()) {
      validationErrors.push(
        `${view.name}: add inspection remarks explaining why the whole quantity is rejected.`
      );
    }
    if (view.excess > 0.0001 && !view.draft.remarks.trim()) {
      validationErrors.push(
        `${view.name}: add a remark for the ${formatNumber(view.excess)} extra accepted pack(s).`
      );
    }
    if (
      view.draft.isSubstituted &&
      (!view.draft.substitutedBrand || !view.draft.substitutedPackId)
    ) {
      validationErrors.push(`${view.name}: select the substituted brand and pack size.`);
    }
  }

  const totalOrderedQty = round2(lineViews.reduce((sum, v) => sum + v.line.orderedQty, 0));
  const totalReceivedQty = round2(activeViews.reduce((sum, v) => sum + v.qty, 0));
  const totalDamagedQty = round2(activeViews.reduce((sum, v) => sum + v.damaged, 0));
  const totalAcceptedQty = round2(activeViews.reduce((sum, v) => sum + v.accepted, 0));
  const totalRejectedQty = round2(activeViews.reduce((sum, v) => sum + v.rejected, 0));
  const totalReceivedValue = round2(activeViews.reduce((sum, v) => sum + v.receivedValue, 0));
  const totalDamagedValue = round2(activeViews.reduce((sum, v) => sum + v.damagedValue, 0));
  const totalAcceptedValue = round2(activeViews.reduce((sum, v) => sum + v.acceptedValue, 0));
  const substitutedViews = activeViews.filter((v) => v.draft.isSubstituted);
  const damagedViews = activeViews.filter((v) => v.damaged > 0);
  const differenceViews = activeViews.filter((v) => Math.abs(v.excess) > 0.0001);

  const handleSaveDraft = () => {
    if (!order || saving) return;
    const result = saveReceiptDraft(
      {
        poId: order.id,
        receivedDate,
        challanNumber,
        notes,
        lines: activeViews.map((view) => ({
          poItemId: view.line.id,
          receivedQty: view.qty,
          damagedQty: view.damaged,
          receivedUnitPrice: view.price,
          expectedPreviouslyReceivedQty: view.draft.expectedPreviouslyReceivedQty,
          damageReason: view.draft.damageReason
            ? (view.draft.damageReason as DamageReason)
            : undefined,
          damageRemarks: view.draft.damageRemarks,
          damagePhotoName: view.draft.damagePhotoName,
          inspectionRemarks: view.draft.inspectionRemarks,
          remarks: view.draft.remarks,
          isSubstituted: view.draft.isSubstituted,
          substitutedBrand: view.subPack?.brand,
          substitutedPackSize: view.subPack?.packSize,
          substitutedFactor: view.subPack?.factor,
          substitutionReason: view.draft.substitutionReason,
        })),
      },
      role
    );

    if (!result.ok) {
      setFeedback({ type: "error", message: result.error ?? "Could not save the draft." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Draft saved for ${order.poNumber}. Quantities, damage notes and remarks are kept — no receipt or stock movement yet.`,
    });
  };

  const handleCompleteInspection = () => {
    if (validationErrors.length > 0) {
      setFeedback({ type: "error", message: validationErrors[0] });
      return;
    }
    setReviewOpen(true);
  };

  const handleSubmitReceipt = () => {
    if (!order || saving) return;
    if (validationErrors.length > 0) {
      setReviewOpen(false);
      setFeedback({ type: "error", message: validationErrors[0] });
      return;
    }

    setSaving(true);
    const result = receivePurchaseOrder(
      {
        poId: order.id,
        receivedDate,
        challanNumber,
        notes,
        lines: activeViews.map((view) => ({
          poItemId: view.line.id,
          receivedQty: view.qty,
          damagedQty: view.damaged,
          receivedUnitPrice: view.price,
          expectedPreviouslyReceivedQty: view.draft.expectedPreviouslyReceivedQty,
          damageReason: view.draft.damageReason
            ? (view.draft.damageReason as DamageReason)
            : undefined,
          damageRemarks: view.draft.damageRemarks,
          damagePhotoName: view.draft.damagePhotoName,
          inspectionRemarks: view.draft.inspectionRemarks,
          remarks: view.draft.remarks,
          isSubstituted: view.draft.isSubstituted,
          substitutedBrand: view.subPack?.brand,
          substitutedPackSize: view.subPack?.packSize,
          substitutedFactor: view.subPack?.factor,
          substitutionReason: view.draft.substitutionReason,
        })),
      },
      role
    );
    setSaving(false);

    if (!result.ok) {
      setReviewOpen(false);
      setFeedback({ type: "error", message: result.error ?? "Failed to save the goods receipt." });
      return;
    }

    setConfirmation({
      code: result.code ?? "",
      poNumber: order.poNumber,
      vendorName: vendor?.name ?? "Vendor",
      productCount: activeViews.length,
      receivedQty: totalReceivedQty,
      damagedQty: totalDamagedQty,
      acceptedQty: totalAcceptedQty,
      acceptedValue: totalAcceptedValue,
      receivedDate,
      inspectionStatus:
        totalAcceptedQty <= 0
          ? "Rejected"
          : totalDamagedQty > 0
          ? "Partially Accepted"
          : "Accepted",
    });
    setReviewOpen(false);
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const receiveAllRemaining = () => {
    setDrafts((prev) => {
      const next = { ...prev };
      if (!order) return next;
      for (const line of order.items) {
        const remaining = Math.max(0, round2(line.orderedQty - line.receivedQty));
        next[line.id] = {
          ...defaultDraft(line),
          ...next[line.id],
          receivedQty: remaining > 0 ? String(remaining) : "0",
        };
      }
      return next;
    });
  };

  const acceptAll = () => {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const [lineId, draft] of Object.entries(prev)) {
        next[lineId] = {
          ...draft,
          damagedQty: "0",
          damageReason: "",
          damageRemarks: "",
          damagePhotoName: "",
        };
      }
      return next;
    });
  };

  const clearQuantities = () => {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const [lineId, draft] of Object.entries(prev)) {
        next[lineId] = {
          ...draft,
          receivedQty: "0",
          damagedQty: "0",
          damageReason: "",
          damageRemarks: "",
          damagePhotoName: "",
          inspectionRemarks: "",
          remarks: "",
        };
      }
      return next;
    });
  };

  if (!order) {
    return (
      <RoleAccessGate
        screen="P4"
        title="Receive Goods"
        allowedRolesLabel="Store Keeper, Store Manager, Purchase Manager, Admin"
      >
        <div className="flex flex-col items-center justify-center py-20">
          <p className="text-slate-500">Purchase order not found.</p>
          <Button
            variant="outline"
            className="mt-4"
            onClick={() => router.push("/procurement/receive")}
          >
            Back to Receive Goods
          </Button>
        </div>
      </RoleAccessGate>
    );
  }

  const gate = (children: React.ReactNode) => (
    <RoleAccessGate
      screen="P4"
      title="Receive Goods"
      allowedRolesLabel="Store Keeper, Store Manager, Purchase Manager, Admin"
    >
      {children}
    </RoleAccessGate>
  );

  if (confirmation) {
    return gate(
      <div className="mx-auto max-w-2xl">
        <Card className="border-emerald-200">
          <CardContent className="space-y-5 p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-heading text-xl font-semibold text-slate-900">
                  Receipt confirmed — stock accepted
                </h2>
                <p className="text-sm text-slate-500">
                  Accepted quantities were added to available stock immediately. Damaged quantities
                  were recorded and excluded. No separate verification step is required.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Receipt Number</p>
              <p className="font-mono text-2xl font-semibold text-slate-900">
                {confirmation.code}
              </p>
            </div>

            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs text-slate-400">Purchase Order</p>
                <p className="font-medium text-slate-900">{confirmation.poNumber}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Vendor</p>
                <p className="font-medium text-slate-900">{confirmation.vendorName}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Products Received</p>
                <p className="font-medium text-slate-900">{confirmation.productCount}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Receipt Date</p>
                <p className="font-medium text-slate-900">{confirmation.receivedDate}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Actually Received</p>
                <p className="font-medium text-slate-900">
                  {formatNumber(confirmation.receivedQty)} packs
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Damaged (excluded)</p>
                <p className="font-medium text-amber-700">
                  {formatNumber(confirmation.damagedQty)} packs
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Accepted into Stock</p>
                <p className="font-medium text-emerald-700">
                  {formatNumber(confirmation.acceptedQty)} packs
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Accepted Value</p>
                <p className="font-medium text-slate-900">
                  {formatINR(confirmation.acceptedValue)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Inspection Status</p>
                <Badge
                  className={cn(
                    "mt-1",
                    inspectionStatusBadgeClass(confirmation.inspectionStatus)
                  )}
                >
                  {confirmation.inspectionStatus}
                </Badge>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
              <Link
                href={`/procurement/receive/receipts/${encodeURIComponent(confirmation.code)}`}
              >
                <Button className="gap-2">View Receipt</Button>
              </Link>
              <Link href={`/procurement/orders/${order.id}#vendor-bill`}>
                <Button variant="outline">Register Vendor Bill on PO</Button>
              </Link>
              <Button variant="ghost" onClick={() => router.push("/procurement/receive")}>
                Back to Dashboard
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (order.items.every((li) => li.receivedQty >= li.orderedQty)) {
    return gate(
      <div className="mx-auto max-w-xl py-16 text-center">
        <PackageCheckIcon />
        <h2 className="mt-3 font-heading text-lg font-semibold text-slate-900">
          {order.poNumber} is fully received
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Every product on this Purchase Order has been accepted into stock. Check the receipt
          history for the inspection record.
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <Link href="/procurement/receive">
            <Button variant="outline">Back to Dashboard</Button>
          </Link>
          <Link href={`/procurement/orders/${order.id}`}>
            <Button variant="ghost">View Purchase Order</Button>
          </Link>
        </div>
      </div>
    );
  }

  return gate(
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link href="/procurement/receive">
            <Button variant="ghost" size="icon" aria-label="Back to Receive Goods">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-mono text-2xl font-semibold text-slate-900">
                {order.poNumber}
              </h2>
              <Badge className={poStatusBadgeClass(order.status)}>{order.status}</Badge>
            </div>
            <p className="text-sm text-slate-500">
              Receive, inspect and accept products against this Purchase Order ·{" "}
              {order.items.length} product(s)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            className="gap-1.5"
            onClick={handleSaveDraft}
            disabled={!canReceive || activeViews.length === 0}
          >
            <Save className="h-4 w-4" /> Save Draft
          </Button>
          <Link href={`/procurement/orders/${order.id}`}>
            <Button variant="ghost">View Purchase Order</Button>
          </Link>
        </div>
      </div>

      {!canReceive && (
        <ReadOnlyRoleNotice message="Only Store Keeper, Store Manager or Admin can record goods receipts." />
      )}

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Step 1 */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Truck className="h-4 w-4 text-primary" /> Step 1 · Purchase Order Information
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 rounded-lg border border-slate-100 bg-slate-50/70 p-4 text-sm sm:grid-cols-3">
            <div>
              <p className="text-xs text-slate-400">Vendor</p>
              <p className="font-medium text-slate-900">{vendor?.name ?? "—"}</p>
              <p className="text-xs text-slate-500">
                {vendor ? `${vendor.contactPerson} · ${vendor.phone}` : "Contact unavailable"}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Department / Store</p>
              <p className="font-medium text-slate-900">
                {requisition?.department ?? "Direct Purchase"}
              </p>
              <p className="text-xs text-slate-500">
                {order.requestCode ? `Requisition ${order.requestCode}` : "Direct Purchase Order"}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Order Date</p>
              <p className="font-medium text-slate-900">{order.orderDate}</p>
              <p className="text-xs text-slate-500">
                Expected delivery {order.expectedDeliveryDate}
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Receipt Date</Label>
              <Input
                type="date"
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Challan / Delivery Note No.</Label>
              <Input
                placeholder="e.g., CH-2026-102"
                value={challanNumber}
                onChange={(e) => setChallanNumber(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Receipt Notes (optional)</Label>
              <Input
                placeholder="Condition on arrival, vehicle, unloading notes..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Step 2 & 3 */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle className="text-base">
                Step 2 · Product Receiving, Inspection &amp; Damage Recording
              </CardTitle>
              <CardDescription>
                Enter the quantity actually received and any damaged packs. Accepted = Received −
                Damaged and is calculated automatically. Use +/− or type directly; Enter jumps to the
                next line.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={receiveAllRemaining}
                disabled={!canReceive}
              >
                Receive all remaining
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={acceptAll}
                disabled={!canReceive}
              >
                Accept all (0 damaged)
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearQuantities}
                disabled={!canReceive}
              >
                Clear
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1500px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                  <th className="pb-3 pr-3 font-medium">Product</th>
                  <th className="pb-3 pr-3 font-medium">SKU</th>
                  <th className="pb-3 pr-3 font-medium">Brand</th>
                  <th className="pb-3 pr-3 font-medium">Pack Size</th>
                  <th className="pb-3 pr-3 font-medium">Ordered</th>
                  <th className="pb-3 pr-3 font-medium">Prev. Received</th>
                  <th className="pb-3 pr-3 font-medium">Remaining</th>
                  <th className="pb-3 pr-3 font-medium">Actually Received</th>
                  <th className="pb-3 pr-3 font-medium">Damaged</th>
                  <th className="pb-3 pr-3 font-medium">Accepted</th>
                  <th className="pb-3 pr-3 font-medium">Inspection Status</th>
                  <th className="pb-3 pr-3 font-medium">Remarks</th>
                  <th className="pb-3 pr-3 font-medium">Actual ₹</th>
                  <th className="pb-3 pr-3 font-medium">Damaged Amount</th>
                  <th className="pb-3 font-medium">Accepted Amount</th>
                </tr>
              </thead>
              <tbody>
                {lineViews.map((view, index) => (
                  <Fragment key={view.line.id}>
                    <tr
                      className={cn(
                        "border-b border-slate-50 align-top",
                        view.isComplete && "bg-slate-50/40 opacity-60",
                        !view.isComplete && view.damaged > 0 && "bg-amber-50/70"
                      )}
                    >
                      <td className="py-3 pr-3">
                        <p className="font-medium text-slate-900">{view.name}</p>
                        {view.isComplete ? (
                          <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" /> Fully received
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft(view.line, {
                                isSubstituted: !view.draft.isSubstituted,
                              })
                            }
                            disabled={!canReceive}
                            className={cn(
                              "mt-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors",
                              view.draft.isSubstituted
                                ? "bg-amber-100 text-amber-800"
                                : "text-slate-500 hover:bg-slate-100"
                            )}
                          >
                            <ArrowRightLeft className="h-3 w-3" />
                            {view.draft.isSubstituted ? "Substitution on" : "Substitute"}
                          </button>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-500">
                        {view.item?.sku ?? "—"}
                      </td>
                      <td className="py-3 pr-3 text-slate-700">{view.pack?.brand ?? "—"}</td>
                      <td className="py-3 pr-3 text-slate-700">
                        {view.pack?.packSize ?? "—"}
                        {view.item && view.pack && (
                          <span className="block text-[11px] text-slate-400">
                            {formatNumber(view.pack.factor)} {view.item.baseUnit}/pack
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-slate-700">
                        {formatNumber(view.line.orderedQty)}
                      </td>
                      <td className="py-3 pr-3 text-slate-700">
                        {formatNumber(view.line.receivedQty)}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={cn(
                            "font-medium",
                            view.remaining > 0 ? "text-amber-700" : "text-slate-500"
                          )}
                        >
                          {formatNumber(view.remaining)}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-7 w-7"
                            aria-label={`Decrease received quantity for ${view.name}`}
                            disabled={!canReceive || view.isComplete}
                            onClick={() =>
                              updateDraft(view.line, {
                                receivedQty: String(Math.max(0, round2(view.qty - 1))),
                              })
                            }
                          >
                            <Minus className="h-3 w-3" />
                          </Button>
                          <Input
                            id={`receive-qty-${index}`}
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="0.01"
                            className="h-8 w-20 text-right"
                            value={view.draft.receivedQty}
                            disabled={!canReceive || view.isComplete}
                            onChange={(e) =>
                              updateDraft(view.line, { receivedQty: e.target.value })
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                document.getElementById(`receive-qty-${index + 1}`)?.focus();
                              }
                            }}
                            aria-label={`Actual received quantity for ${view.name}`}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-7 w-7"
                            aria-label={`Increase received quantity for ${view.name}`}
                            disabled={!canReceive || view.isComplete}
                            onClick={() =>
                              updateDraft(view.line, {
                                receivedQty: String(round2(view.qty + 1)),
                              })
                            }
                          >
                            <Plus className="h-3 w-3" />
                          </Button>
                        </div>
                        {view.qty > 0 && view.physicalExcess > 0.0001 && (
                          <p className="mt-1 text-[11px] font-medium text-amber-700">
                            +{formatNumber(view.physicalExcess)} over remaining
                          </p>
                        )}
                        {view.qty > 0 && view.physicalExcess < -0.0001 && (
                          <p className="mt-1 text-[11px] text-slate-500">
                            {formatNumber(Math.abs(view.physicalExcess))} short
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <Input
                          id={`receive-damaged-${index}`}
                          type="number"
                          inputMode="decimal"
                          min="0"
                          max={view.qty}
                          step="0.01"
                          className={cn(
                            "h-8 w-20 text-right",
                            view.damaged > 0 && "border-amber-300 bg-amber-50 font-medium"
                          )}
                          value={view.draft.damagedQty}
                          disabled={!canReceive || view.isComplete || view.qty <= 0}
                          onChange={(e) =>
                            updateDraft(view.line, { damagedQty: e.target.value })
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              document.getElementById(`receive-damaged-${index + 1}`)?.focus();
                            }
                          }}
                          aria-label={`Damaged quantity for ${view.name}`}
                        />
                        {view.damaged > view.qty + 0.0001 && (
                          <p className="mt-1 text-[11px] font-medium text-red-600">
                            exceeds received qty
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={cn(
                            "font-semibold",
                            view.accepted > 0 ? "text-emerald-700" : "text-slate-400"
                          )}
                        >
                          {formatNumber(view.accepted)}
                        </span>
                        <span className="block text-[11px] text-slate-400">auto</span>
                      </td>
                      <td className="py-3 pr-3">
                        <Badge className={inspectionStatusBadgeClass(view.inspectionStatus)}>
                          {view.inspectionStatus}
                        </Badge>
                        {view.damaged > 0 && (
                          <p className="mt-1 text-[11px] text-amber-800">
                            {view.draft.damageReason || "Reason required"}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <Input
                          className="h-8 w-40"
                          placeholder={
                            view.excess > 0.0001 ? "Excess reason (required)" : "Optional"
                          }
                          value={view.draft.remarks}
                          disabled={!canReceive || view.isComplete}
                          onChange={(e) => updateDraft(view.line, { remarks: e.target.value })}
                          aria-label={`Receiving remarks for ${view.name}`}
                        />
                      </td>
                      <td className="py-3 pr-3">
                        <Input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.01"
                          className="h-8 w-24 text-right"
                          value={view.draft.unitPrice}
                          disabled={!canReceive || view.isComplete}
                          onChange={(e) =>
                            updateDraft(view.line, { unitPrice: e.target.value })
                          }
                          aria-label={`Actual unit price for ${view.name}`}
                        />
                      </td>
                      <td className="py-3 pr-3 font-medium text-amber-700">
                        {formatINR(view.damagedValue)}
                      </td>
                      <td className="py-3 pr-3 font-semibold text-emerald-700">
                        {formatINR(view.acceptedValue)}
                      </td>
                    </tr>

                    {view.damaged > 0 && !view.isComplete && (
                      <tr className="border-b border-amber-100 bg-amber-50/60">
                        <td colSpan={TABLE_COLUMNS} className="px-1 py-3">
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <div className="space-y-1">
                              <Label className="text-xs">Damage Reason (required)</Label>
                              <Select
                                value={view.draft.damageReason || undefined}
                                onValueChange={(reason) =>
                                  updateDraft(view.line, { damageReason: reason })
                                }
                                disabled={!canReceive}
                              >
                                <SelectTrigger className="h-9">
                                  <SelectValue placeholder="Select damage reason" />
                                </SelectTrigger>
                                <SelectContent>
                                  {DAMAGE_REASONS.map((reason) => (
                                    <SelectItem key={reason} value={reason}>
                                      {reason}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs">
                                Damage Remarks{view.draft.damageReason === "Other" ? " (required)" : ""}
                              </Label>
                              <Input
                                className="h-9"
                                placeholder="What happened to these packs?"
                                value={view.draft.damageRemarks}
                                disabled={!canReceive}
                                onChange={(e) =>
                                  updateDraft(view.line, { damageRemarks: e.target.value })
                                }
                                aria-label={`Damage remarks for ${view.name}`}
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs">Inspection Remarks</Label>
                              <Input
                                className="h-9"
                                placeholder={
                                  view.accepted <= 0
                                    ? "Why is the whole quantity rejected?"
                                    : "Condition notes, returned to vendor..."
                                }
                                value={view.draft.inspectionRemarks}
                                disabled={!canReceive}
                                onChange={(e) =>
                                  updateDraft(view.line, { inspectionRemarks: e.target.value })
                                }
                                aria-label={`Inspection remarks for ${view.name}`}
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs">Damage Photo (optional)</Label>
                              <div className="flex items-center gap-2">
                                <Input
                                  type="file"
                                  accept="image/*"
                                  className="h-9 cursor-pointer text-xs file:mr-2 file:rounded file:border-0 file:bg-slate-100 file:px-2 file:py-1 file:text-xs"
                                  disabled={!canReceive}
                                  onChange={(e) =>
                                    updateDraft(view.line, {
                                      damagePhotoName: e.target.files?.[0]?.name ?? "",
                                    })
                                  }
                                  aria-label={`Damage photo for ${view.name}`}
                                />
                                {view.draft.damagePhotoName && (
                                  <button
                                    type="button"
                                    className="text-[11px] text-slate-500 underline"
                                    onClick={() => updateDraft(view.line, { damagePhotoName: "" })}
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500">
                                {view.draft.damagePhotoName
                                  ? `Attached: ${view.draft.damagePhotoName}`
                                  : "File name is stored with the receipt record."}
                              </p>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}

                    {view.draft.isSubstituted && !view.isComplete && (
                      <tr className="border-b border-slate-50 bg-amber-50/40">
                        <td colSpan={TABLE_COLUMNS} className="py-3">
                          <div className="grid gap-3 sm:grid-cols-4">
                            <div className="space-y-1">
                              <Label className="text-xs">Actual Brand Received</Label>
                              <Select
                                value={view.draft.substitutedBrand || undefined}
                                onValueChange={(brand) =>
                                  updateDraft(view.line, {
                                    substitutedBrand: brand,
                                    substitutedPackId: "",
                                  })
                                }
                                disabled={!canReceive}
                              >
                                <SelectTrigger className="h-9">
                                  <SelectValue placeholder="Select brand" />
                                </SelectTrigger>
                                <SelectContent>
                                  {Array.from(
                                    new Set((view.item?.packs ?? []).map((p) => p.brand))
                                  ).map((brand) => (
                                    <SelectItem key={brand} value={brand}>
                                      {brand}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs">Actual Pack Size</Label>
                              <Select
                                value={view.draft.substitutedPackId || undefined}
                                onValueChange={(packId) =>
                                  updateDraft(view.line, { substitutedPackId: packId })
                                }
                                disabled={!canReceive || !view.draft.substitutedBrand}
                              >
                                <SelectTrigger className="h-9">
                                  <SelectValue placeholder="Select pack size" />
                                </SelectTrigger>
                                <SelectContent>
                                  {(view.item?.packs ?? [])
                                    .filter((p) => p.brand === view.draft.substitutedBrand)
                                    .map((p) => (
                                      <SelectItem key={p.id} value={p.id}>
                                        {p.packSize} ({formatNumber(p.factor)} {view.item?.baseUnit}
                                        /pack)
                                      </SelectItem>
                                    ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="space-y-1 sm:col-span-2">
                              <Label className="text-xs">Substitution Remarks</Label>
                              <Input
                                className="h-9"
                                placeholder="Why was the brand / pack substituted?"
                                value={view.draft.substitutionReason}
                                disabled={!canReceive}
                                onChange={(e) =>
                                  updateDraft(view.line, { substitutionReason: e.target.value })
                                }
                              />
                            </div>
                          </div>
                          <p className="mt-2 text-[11px] text-amber-800">
                            Original order stays unchanged: {view.pack?.brand ?? "—"} ·{" "}
                            {view.pack?.packSize ?? "—"}. Catalogue is never modified.
                          </p>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Step 4 · Receipt summary */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Step 3 · Receipt Summary</CardTitle>
          <CardDescription>
            Accepted quantities only are added to stock when the receipt is submitted.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Total Products", value: String(activeViews.length) },
              { label: "Total Ordered Qty", value: `${formatNumber(totalOrderedQty)} packs` },
              { label: "Total Received Qty", value: `${formatNumber(totalReceivedQty)} packs` },
              { label: "Total Damaged Qty", value: `${formatNumber(totalDamagedQty)} packs` },
              { label: "Total Accepted Qty", value: `${formatNumber(totalAcceptedQty)} packs` },
              { label: "Total Rejected Qty", value: `${formatNumber(totalRejectedQty)} packs` },
              { label: "Total Received Value", value: formatINR(totalReceivedValue) },
              { label: "Total Damaged Amount", value: formatINR(totalDamagedValue) },
              { label: "Total Accepted Value", value: formatINR(totalAcceptedValue) },
            ].map((stat) => (
              <div key={stat.label} className="rounded-lg border border-slate-200 p-3">
                <p className="text-xs text-slate-500">{stat.label}</p>
                <p className="mt-1 font-semibold text-slate-900">{stat.value}</p>
              </div>
            ))}

          </div>

          <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              {validationErrors.length > 0 ? (
                <span className="flex items-center gap-1.5 text-amber-700">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {validationErrors.length} item(s) need attention
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Inspection details complete
                </span>
              )}
              <span className="text-slate-400">
                {formatNumber(totalAcceptedQty)} packs will enter stock ·{" "}
                {formatNumber(totalRejectedQty)} excluded
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                className="gap-1.5"
                onClick={handleSaveDraft}
                disabled={!canReceive || activeViews.length === 0}
              >
                <Save className="h-4 w-4" /> Save Draft
              </Button>
              <Button
                onClick={handleCompleteInspection}
                disabled={!canReceive || validationErrors.length > 0}
                className="gap-2"
              >
                <ClipboardCheck className="h-4 w-4" /> Complete Inspection
              </Button>
            </div>
          </div>

          {validationErrors.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <ul className="space-y-1">
                {validationErrors.slice(0, 5).map((error) => (
                  <li key={error} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                    {error}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Step 4 · Review & submit */}
      <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
        <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Step 4 · Review &amp; Submit Receipt · {order.poNumber}</DialogTitle>
            <DialogDescription>
              Confirm the inspection outcome. Submitting adds the accepted quantities to stock
              immediately — there is no separate approval step.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-4">
            {[
              { label: "Products", value: String(activeViews.length) },
              { label: "Received", value: `${formatNumber(totalReceivedQty)} packs` },
              { label: "Damaged", value: `${formatNumber(totalDamagedQty)} packs` },
              { label: "Accepted", value: `${formatNumber(totalAcceptedQty)} packs` },
            ].map((stat) => (
              <div key={stat.label} className="rounded-lg border border-slate-200 p-3">
                <p className="text-xs text-slate-500">{stat.label}</p>
                <p className="mt-1 font-semibold text-slate-900">{stat.value}</p>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-100">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-left text-xs text-slate-500">
                  <th className="px-3 py-2 font-medium">Product</th>
                  <th className="px-3 py-2 font-medium">Ordered</th>
                  <th className="px-3 py-2 font-medium">Received</th>
                  <th className="px-3 py-2 font-medium">Damaged</th>
                  <th className="px-3 py-2 font-medium">Accepted</th>
                  <th className="px-3 py-2 font-medium">Inspection</th>
                  <th className="px-3 py-2 font-medium">Actual ₹</th>
                  <th className="px-3 py-2 font-medium">Damaged Amount</th>
                  <th className="px-3 py-2 font-medium">Accepted Amount</th>
                </tr>
              </thead>
              <tbody>
                {activeViews.map((view) => (
                  <tr key={view.line.id} className="border-b border-slate-50 align-top">
                    <td className="px-3 py-2">
                      <p className="font-medium text-slate-900">{view.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {view.pack?.brand} · {view.pack?.packSize}
                      </p>
                      {view.draft.isSubstituted && (
                        <p className="mt-1 inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] text-amber-800">
                          <ArrowRightLeft className="h-2.5 w-2.5" />
                          Sub: {view.subPack?.brand} ({view.subPack?.packSize})
                        </p>
                      )}
                      {view.damaged > 0 && (
                        <p className="mt-1 text-[11px] text-amber-800">
                          Damage: {view.draft.damageReason}
                          {view.draft.damageRemarks ? ` — ${view.draft.damageRemarks}` : ""}
                          {view.draft.damagePhotoName
                            ? ` · Photo: ${view.draft.damagePhotoName}`
                            : ""}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      {formatNumber(view.line.orderedQty)}
                      <span className="block text-[11px] text-slate-400">
                        prev {formatNumber(view.line.receivedQty)}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-medium text-slate-900">
                      {formatNumber(view.qty)}
                    </td>
                    <td className="px-3 py-2 font-medium text-amber-700">
                      {formatNumber(view.damaged)}
                    </td>
                    <td className="px-3 py-2 font-semibold text-emerald-700">
                      {formatNumber(view.accepted)}
                    </td>
                    <td className="px-3 py-2">
                      <Badge className={inspectionStatusBadgeClass(view.inspectionStatus)}>
                        {view.inspectionStatus}
                      </Badge>
                      {view.draft.inspectionRemarks && (
                        <p className="mt-1 max-w-[160px] text-[11px] text-slate-500">
                          “{view.draft.inspectionRemarks}”
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2 text-slate-900">{formatINR(view.price)}</td>
                    <td className="px-3 py-2 font-medium text-amber-700">
                      {formatINR(view.damagedValue)}
                    </td>
                    <td className="px-3 py-2 font-semibold text-emerald-700">
                      {formatINR(view.acceptedValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={6} className="px-3 pt-3 text-right text-xs text-slate-500">
                    Received value (audit) {formatINR(totalReceivedValue)} · Damaged amount{" "}
                    <span className="font-medium text-amber-700">
                      {formatINR(totalDamagedValue)}
                    </span>{" "}
                    · Accepted value
                  </td>
                  <td className="px-3 pt-3 text-sm font-semibold text-primary">
                    {formatINR(totalAcceptedValue)}
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="grid gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 p-3">
              <p className="font-medium text-slate-700">Damaged / rejected items</p>
              {damagedViews.length === 0 ? (
                <p className="mt-1 text-slate-500">No damage recorded in this delivery.</p>
              ) : (
                <ul className="mt-1 space-y-1 text-slate-600">
                  {damagedViews.map((view) => (
                    <li key={view.line.id}>
                      {view.name}: {formatNumber(view.damaged)} damaged,{" "}
                      {formatNumber(view.accepted)} accepted — {view.draft.damageReason}
                      {view.draft.damageRemarks ? ` (“${view.draft.damageRemarks}”)` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-lg border border-slate-200 p-3">
              <p className="font-medium text-slate-700">Quantity & substitution notes</p>
              {differenceViews.length === 0 && substitutedViews.length === 0 ? (
                <p className="mt-1 text-slate-500">No short, excess or substituted products.</p>
              ) : (
                <ul className="mt-1 space-y-1 text-slate-600">
                  {differenceViews.map((view) => (
                    <li key={`diff-${view.line.id}`}>
                      {view.name}:{" "}
                      {view.excess > 0.0001
                        ? `+${formatNumber(view.excess)} accepted over remaining`
                        : `${formatNumber(Math.abs(view.excess))} short of remaining`}
                      {view.draft.remarks ? ` — “${view.draft.remarks}”` : ""}
                    </li>
                  ))}
                  {substitutedViews.map((view) => (
                    <li key={`sub-${view.line.id}`}>
                      {view.name}: {view.pack?.brand} → {view.subPack?.brand} (
                      {view.subPack?.packSize})
                      {view.draft.substitutionReason
                        ? ` — “${view.draft.substitutionReason}”`
                        : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-900">
            <p className="flex items-center gap-1.5 font-medium">
              <ShieldCheck className="h-3.5 w-3.5" /> Stock is accepted on submit
            </p>
            <p className="mt-1">
              {formatNumber(totalAcceptedQty)} accepted packs will be added to available stock for{" "}
              {order.poNumber}
              {order.requestCode ? ` (${order.requestCode})` : ""}. {formatNumber(totalRejectedQty)}{" "}
              damaged/rejected packs stay out of inventory and remain outstanding on the order.
            </p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReviewOpen(false)}>
              Back to Edit
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleSaveDraft}
              disabled={saving}
              className="gap-1.5"
            >
              <Save className="h-4 w-4" /> Save Draft
            </Button>
            <Button type="button" onClick={handleSubmitReceipt} disabled={saving}>
              {saving ? "Submitting..." : "Submit Receipt & Accept Stock"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PackageCheckIcon() {
  return (
    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
      <CheckCircle2 className="h-6 w-6" />
    </div>
  );
}
