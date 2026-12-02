"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRightLeft, FileText } from "lucide-react";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { formatINR, inspectionStatusBadgeClass } from "@/lib/procurement-utils";
import {
  groupReceipts,
  lineAcceptedAmount,
  lineAcceptedQty,
  lineDamagedAmount,
  lineDamagedQty,
  lineInspectionStatus,
} from "@/lib/receipt-utils";
import { cn, formatNumber } from "@/lib/utils";
import { RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default function GoodsReceiptDetailPage() {
  const params = useParams();
  const router = useRouter();
  const receiptCode = decodeURIComponent(String(params.receiptCode));

  const { stockIns, purchaseOrders, vendors, purchaseRequests } = useProcurementStore();
  const { itemsById } = useCatalogueStore();

  const receipt = useMemo(
    () => groupReceipts(stockIns).find((r) => r.receiptCode === receiptCode),
    [stockIns, receiptCode]
  );

  const order = receipt?.poId ? purchaseOrders.find((p) => p.id === receipt.poId) : undefined;
  const vendor = receipt ? vendors.find((v) => v.id === receipt.vendorId) : undefined;
  const requisition = order?.requestId
    ? purchaseRequests.find((r) => r.id === order.requestId)
    : undefined;

  if (!receipt) {
    return (
      <RoleAccessGate
        screen="P4"
        title="Goods Receipt"
        allowedRolesLabel="Store Keeper, Store Manager, Purchase Manager, Admin"
      >
        <div className="flex flex-col items-center justify-center py-20">
          <p className="text-slate-500">Goods receipt not found.</p>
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

  return (
    <RoleAccessGate
      screen="P4"
      title="Goods Receipt"
      allowedRolesLabel="Store Keeper, Store Manager, Purchase Manager, Admin"
    >
      <div className="mx-auto max-w-5xl space-y-6">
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
                  {receipt.receiptCode}
                </h2>
                <Badge className={inspectionStatusBadgeClass(receipt.inspectionStatus)}>
                  {receipt.inspectionStatus}
                </Badge>
              </div>
              <p className="text-sm text-slate-500">
                Goods receipt recorded on {receipt.receivedDate} by {receipt.receivedBy}
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: "Products", value: String(receipt.productCount) },
            { label: "Received Quantity", value: `${formatNumber(receipt.receivedQty)} packs` },
            { label: "Damaged (excluded)", value: `${formatNumber(receipt.damagedQty)} packs` },
            { label: "Damaged Amount", value: formatINR(receipt.damagedAmount) },
            { label: "Accepted into Stock", value: `${formatNumber(receipt.acceptedQty)} packs` },
            { label: "Accepted Value", value: formatINR(receipt.acceptedAmount) },
            { label: "Received Value (audit)", value: formatINR(receipt.receivedAmount) },
          ].map((kpi) => (
            <Card key={kpi.label}>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">{kpi.label}</p>
                <p className="mt-1 text-lg font-semibold text-slate-900">{kpi.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="h-4 w-4 text-primary" /> Receipt Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-slate-400">Purchase Order</p>
                  <p className="font-medium text-slate-800">
                    {order ? (
                      <Link
                        href={`/procurement/orders/${order.id}`}
                        className="font-mono text-primary hover:underline"
                      >
                        {order.poNumber}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Vendor</p>
                  <p className="font-medium text-slate-800">{vendor?.name ?? "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Department / Store</p>
                  <p className="font-medium text-slate-800">
                    {requisition?.department ?? "Direct Purchase"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Requisition</p>
                  <p className="font-medium text-slate-800">
                    {order?.requestCode ?? "Direct PO"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Challan / Delivery Note</p>
                  <p className="font-medium text-slate-800">
                    {receipt.lines[0]?.challanNumber ?? "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Recorded At</p>
                  <p className="font-medium text-slate-800">
                    {receipt.createdAt.slice(0, 10)}
                  </p>
                </div>
              </div>

              {receipt.lines[0]?.notes && (
                <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs text-slate-600">
                  <p className="font-medium text-slate-700">Notes</p>
                  <p className="mt-1">{receipt.lines[0].notes}</p>
                </div>
              )}

              <div
                className={cn(
                  "rounded-lg border p-3 text-xs",
                  receipt.inspectionStatus === "Pending Inspection"
                    ? "border-amber-200 bg-amber-50 text-amber-900"
                    : receipt.inspectionStatus === "Rejected"
                    ? "border-red-200 bg-red-50 text-red-900"
                    : "border-emerald-200 bg-emerald-50 text-emerald-900"
                )}
              >
                {receipt.inspectionStatus === "Pending Inspection"
                  ? "Historic receipt recorded before in-P4 acceptance. Its stock was never released to inventory."
                  : receipt.inspectionStatus === "Rejected"
                  ? "Inspection rejected the full quantity. No stock was added to the catalogue."
                  : receipt.lines.every((line) => line.acceptedQty === undefined)
                  ? "This receipt predates in-P4 inspection. Its received quantity is treated as accepted and was released to stock."
                  : `${formatNumber(
                      receipt.acceptedQty
                    )} accepted packs were added to available stock on submit. ${
                      receipt.damagedQty > 0
                        ? `${formatNumber(receipt.damagedQty)} damaged packs were recorded and excluded.`
                        : "No damaged quantities were recorded."
                    }`}
              </div>
              {receipt.lines.some((line) => line.inspectedBy) && (
                <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs text-slate-600">
                  <p className="font-medium text-slate-700">Inspected by</p>
                  <p className="mt-1">
                    {receipt.lines.find((line) => line.inspectedBy)?.inspectedBy} ·{" "}
                    {(receipt.lines.find((line) => line.inspectedAt)?.inspectedAt ?? "").slice(
                      0,
                      10
                    )}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Order Reference</CardTitle>
              <CardDescription>
                What was ordered versus what arrived on this receipt.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {order ? (
                order.items.map((li) => {
                  const line = receipt.lines.find((l) => l.poItemId === li.id);
                  const item = itemsById[li.itemId];
                  const pack = item?.packs.find((p) => p.id === li.packId);
                  return (
                    <div
                      key={li.id}
                      className="flex items-start justify-between gap-3 border-b border-slate-50 pb-2 text-xs last:border-0"
                    >
                      <div>
                        <p className="font-medium text-slate-800">
                          {item?.name ?? li.itemId}
                        </p>
                        <p className="text-slate-500">
                          {pack?.brand} · {pack?.packSize}
                        </p>
                      </div>
                      <div className="text-right text-slate-600">
                        <p>
                          Ordered {formatNumber(li.orderedQty)} · now{" "}
                          {formatNumber(li.receivedQty)}
                        </p>
                        <p className="text-slate-400">
                          this receipt {line ? formatNumber(line.receivedQty) : "0"} packs
                        </p>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-slate-500">
                  This receipt is not linked to a Purchase Order.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Received Products ({receipt.lines.length})
            </CardTitle>
            <CardDescription>
              Received, damaged and accepted quantities and amounts are stored separately. The
              actual purchase price is used for stock valuation and billing.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1120px] text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                    <th className="pb-3 pr-3 font-medium">Product</th>
                    <th className="pb-3 pr-3 font-medium">Received Brand / Pack</th>
                    <th className="pb-3 pr-3 font-medium">Received</th>
                    <th className="pb-3 pr-3 font-medium">Damaged</th>
                    <th className="pb-3 pr-3 font-medium">Accepted</th>
                    <th className="pb-3 pr-3 font-medium">Actual ₹</th>
                    <th className="pb-3 pr-3 font-medium">Damaged Amount</th>
                    <th className="pb-3 pr-3 font-medium">Accepted Amount</th>
                    <th className="pb-3 pr-3 font-medium">Inspection</th>
                    <th className="pb-3 font-medium">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {receipt.lines.map((line) => {
                    const item = itemsById[line.itemId];
                    const orderedPack = item?.packs.find((p) => p.id === line.packId);
                    return (
                      <tr key={line.id} className="border-b border-slate-50 align-top">
                        <td className="py-3 pr-3">
                          <p className="font-medium text-slate-900">
                            {item?.name ?? line.itemId}
                          </p>
                          <p className="text-xs text-slate-500">{item?.sku}</p>
                        </td>
                        <td className="py-3 pr-3 text-slate-700">
                          {line.isSubstituted
                            ? `${line.substitutedBrand} · ${line.substitutedPackSize}`
                            : `${orderedPack?.brand ?? "—"} · ${orderedPack?.packSize ?? "—"}`}
                          {line.isSubstituted && (
                            <span className="mt-1 flex items-center gap-1 text-[11px] text-amber-800">
                              <ArrowRightLeft className="h-3 w-3" />
                              Substituted for {orderedPack?.brand} · {orderedPack?.packSize}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-3 font-medium text-slate-900">
                          {formatNumber(line.receivedQty)} packs
                          <span className="block text-[11px] font-normal text-slate-500">
                            {formatNumber(line.receivedQty * (line.substitutedFactor ?? orderedPack?.factor ?? 1))}{" "}
                            {item?.baseUnit}
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={
                              lineDamagedQty(line) > 0
                                ? "font-medium text-amber-700"
                                : "text-slate-400"
                            }
                          >
                            {formatNumber(lineDamagedQty(line))} packs
                          </span>
                        </td>
                        <td className="py-3 pr-3 font-semibold text-emerald-700">
                          {formatNumber(lineAcceptedQty(line))} packs
                          <span className="block text-[11px] font-normal text-slate-500">
                            {formatNumber(
                              lineAcceptedQty(line) *
                                (line.substitutedFactor ?? orderedPack?.factor ?? 1)
                            )}{" "}
                            {item?.baseUnit} to stock
                          </span>
                        </td>
                        <td className="py-3 pr-3 text-slate-900">
                          {formatINR(line.receivedUnitPrice)}
                        </td>
                        <td className="py-3 pr-3 font-medium text-amber-700">
                          {formatINR(lineDamagedAmount(line))}
                        </td>
                        <td className="py-3 pr-3 font-semibold text-emerald-700">
                          {formatINR(lineAcceptedAmount(line))}
                        </td>
                        <td className="py-3 pr-3">
                          <Badge className={inspectionStatusBadgeClass(lineInspectionStatus(line))}>
                            {lineInspectionStatus(line)}
                          </Badge>
                        </td>
                        <td className="py-3 text-xs text-slate-500">
                          {lineDamagedQty(line) > 0 && (
                            <p className="font-medium text-amber-800">
                              {line.damageReason ?? "Damage"}
                              {line.damageRemarks ? ` — ${line.damageRemarks}` : ""}
                            </p>
                          )}
                          {line.damagePhotoName && (
                            <p className="text-[11px] text-slate-500">
                              Photo: {line.damagePhotoName}
                            </p>
                          )}
                          {line.inspectionRemarks && (
                            <p className="text-[11px] text-slate-500">
                              Inspection: {line.inspectionRemarks}
                            </p>
                          )}
                          {line.substitutionReason && <p>{line.substitutionReason}</p>}
                          {line.notes && <p className="text-slate-400">{line.notes}</p>}
                          {!line.substitutionReason &&
                            !line.notes &&
                            !line.inspectionRemarks &&
                            lineDamagedQty(line) === 0 &&
                            "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <p className="text-xs text-slate-400">
          Receipt {receipt.receiptCode} is part of the audit trail for {order?.poNumber ?? "this delivery"}.
          Original purchase order quantities are never overwritten.
        </p>
      </div>
    </RoleAccessGate>
  );
}
