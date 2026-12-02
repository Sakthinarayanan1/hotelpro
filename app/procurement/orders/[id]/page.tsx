"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Mail,
  PackageCheck,
  Phone,
  Receipt,
  Truck,
  XCircle,
} from "lucide-react";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import {
  computeBillFinancials,
  computeBillVariance,
  formatINR,
  billStatusBadgeClass,
  paymentStatusBadgeClass,
  poStatusBadgeClass,
  ROLE_PERMISSIONS,
} from "@/lib/procurement-utils";
import {
  lineAcceptedQty,
  poAcceptedValue,
  poReceiptEntries,
} from "@/lib/receipt-utils";
import { formatNumber } from "@/lib/utils";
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

export default function PurchaseOrderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const poId = String(params.id);

  const {
    purchaseOrders,
    vendors,
    purchaseRequests,
    stockIns,
    bills,
    payments,
    creditNotes,
    createVendorBillForPurchaseOrder,
    approveBill,
    cancelBill,
  } = useProcurementStore();
  const { itemsById, categories, role } = useCatalogueStore();

  const order = purchaseOrders.find((po) => po.id === poId);
  const vendor = order ? vendors.find((v) => v.id === order.vendorId) : undefined;
  const requisition = order?.requestId
    ? purchaseRequests.find((r) => r.id === order.requestId)
    : undefined;

  const [billNumber, setBillNumber] = useState("");
  const [billDate, setBillDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [billedAmount, setBilledAmount] = useState("");
  const [billNotes, setBillNotes] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [confirmAction, setConfirmAction] = useState<null | "approve" | "cancel">(null);
  const [cancelReason, setCancelReason] = useState("");

  const acceptedValue = order ? poAcceptedValue(stockIns, order.id) : 0;
  const acceptedReceipts = order
    ? poReceiptEntries(stockIns, order.id).filter((entry) => lineAcceptedQty(entry) > 0)
    : [];
  const acceptedQty = acceptedReceipts.reduce((sum, entry) => sum + lineAcceptedQty(entry), 0);

  const activeBill = order
    ? bills.find(
        (b) => b.poId === order.id && b.status !== "Cancelled" && b.status !== "Voided"
      )
    : undefined;
  const billFin = activeBill
    ? computeBillFinancials(activeBill, payments, creditNotes)
    : undefined;
  const billVariance = activeBill ? computeBillVariance(activeBill) : undefined;

  useEffect(() => {
    if (activeBill || acceptedValue <= 0) return;
    const today = new Date().toISOString().slice(0, 10);
    setBillNumber((prev) => prev || `INV-${order?.poNumber ?? ""}`);
    setBillDate((prev) => prev || today);
    setDueDate((prev) => prev || today);
    setBilledAmount((prev) => prev || String(acceptedValue));
  }, [activeBill, acceptedValue, order?.poNumber]);

  if (!order) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <p className="text-slate-500">Purchase order not found.</p>
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => router.push("/procurement/orders")}
        >
          Back to Purchase Orders
        </Button>
      </div>
    );
  }

  const totalPacks = order.items.reduce((sum, li) => sum + li.orderedQty, 0);
  const receivedPacks = order.items.reduce((sum, li) => sum + li.receivedQty, 0);
  const fullyReceived = order.items.every((li) => li.receivedQty >= li.orderedQty);

  const canRegisterBill = ROLE_PERMISSIONS.canCreateVendorBill(role);
  const canApproveBill = ROLE_PERMISSIONS.canApproveBills(role);

  const handleRegisterBill = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createVendorBillForPurchaseOrder(
      {
        poId: order.id,
        billNumber,
        billDate,
        dueDate,
        billedAmount: Number(billedAmount),
        notes: billNotes,
      },
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Failed to register the vendor bill." });
      return;
    }
    setFeedback({ type: "success", message: `Invoice ${res.code} registered — pending approval.` });
  };

  const handleConfirmAction = () => {
    if (!activeBill) return;
    if (confirmAction === "approve") {
      const res = approveBill(activeBill.id, undefined, role);
      setFeedback({
        type: res.ok ? "success" : "error",
        message: res.ok
          ? `Invoice ${activeBill.billNumber} approved and payable in P8.`
          : res.error ?? "Approval failed.",
      });
    } else if (confirmAction === "cancel") {
      const res = cancelBill(activeBill.id, cancelReason, role);
      setFeedback({
        type: res.ok ? "success" : "error",
        message: res.ok
          ? `Invoice ${activeBill.billNumber} cancelled.`
          : res.error ?? "Cancellation failed.",
      });
    }
    setConfirmAction(null);
    setCancelReason("");
  };

  return (
    <RoleAccessGate
      screen="PO_DETAIL"
      title="Purchase Order Detail"
      allowedRolesLabel="Purchase Manager, Store Manager, Store Keeper, Accounts, Owner, Admin"
    >
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Link href="/procurement/orders">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-mono text-2xl font-semibold text-slate-900">
                  {order.poNumber}
                </h2>
                <Badge className={poStatusBadgeClass(order.status)}>{order.status}</Badge>
                <Badge variant="outline">
                  {order.sourceType === "direct" ? "Direct PO" : "From Requisition"}
                </Badge>
              </div>
              <p className="text-sm text-slate-500">
                Ordered on {order.orderDate} by {order.createdBy}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/procurement/receive/${order.id}`}>
              <Button variant="outline" className="gap-2">
                <Truck className="h-4 w-4" /> Receive Goods (P4)
              </Button>
            </Link>
            {order.requestId && order.requestCode && (
              <Link href={`/procurement/requests/${order.requestId}`}>
                <Button variant="outline" className="gap-2">
                  <ClipboardList className="h-4 w-4" /> Requisition {order.requestCode}
                </Button>
              </Link>
            )}
            {order.reorderRequestId && order.reorderRequestCode && (
              <Link href={`/procurement/reorder/${order.reorderRequestId}`}>
                <Button variant="outline" className="gap-2">
                  <Truck className="h-4 w-4" /> Reorder {order.reorderRequestCode}
                </Button>
              </Link>
            )}
          </div>
        </div>

        {/* Summary */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Products", value: `${order.items.length}` },
            { label: "Ordered Packs", value: formatNumber(totalPacks) },
            { label: "Received Packs", value: formatNumber(receivedPacks) },
            { label: "Total Amount", value: formatINR(order.totalAmount) },
          ].map((k) => (
            <Card key={k.label}>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">{k.label}</p>
                <p className="mt-1 text-xl font-semibold text-slate-900">{k.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Vendor */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Vendor Details</CardTitle>
            </CardHeader>
            <CardContent>
              {vendor ? (
                <div className="space-y-3 rounded-lg border border-slate-100 bg-slate-50/70 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Building2 className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="font-semibold text-slate-900">{vendor.name}</p>
                        <p className="text-xs text-slate-500">
                          {vendor.code} · {vendor.paymentTerms}
                        </p>
                      </div>
                    </div>
                    <Link href={`/procurement/vendors/statements/${vendor.id}`}>
                      <Button variant="ghost" size="sm" className="text-xs">
                        Statement
                      </Button>
                    </Link>
                  </div>
                  <div className="grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
                    <p className="flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      {vendor.phone} ({vendor.contactPerson})
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-slate-400" />
                      {vendor.email}
                    </p>
                  </div>
                  <p className="text-xs text-slate-500">
                    GSTIN: <span className="font-mono text-slate-700">{vendor.gstin}</span>
                  </p>
                </div>
              ) : (
                <p className="text-sm text-slate-500">Vendor details unavailable.</p>
              )}
            </CardContent>
          </Card>

          {/* Order Terms */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Truck className="h-4 w-4 text-primary" /> Order & Delivery
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-slate-400">Order Date</p>
                  <p className="font-medium text-slate-800">{order.orderDate}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Expected Delivery</p>
                  <p className="font-medium text-slate-800">{order.expectedDeliveryDate}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Payment Terms</p>
                  <p className="font-medium text-slate-800">{order.paymentTerms}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Linked Requisition</p>
                  <p className="font-medium text-slate-800">
                    {order.requestCode ?? "Direct PO"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Reorder Request</p>
                  <p className="font-medium text-slate-800">
                    {order.reorderRequestCode ?? "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Created By</p>
                  <p className="font-medium text-slate-800">{order.createdBy}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Delivery Status</p>
                  <p className="font-medium text-slate-800">
                    {fullyReceived
                      ? "Fully received"
                      : receivedPacks > 0
                      ? "Partially received"
                      : "Awaiting goods receipt"}
                  </p>
                </div>
              </div>

              {requisition && (
                <div className="rounded-lg border border-blue-100 bg-blue-50/50 p-3 text-xs text-blue-900">
                  Generated from {requisition.code} · {requisition.department} ·{" "}
                  {requisition.priority} priority
                </div>
              )}

              {order.remarks && (
                <div>
                  <p className="text-xs font-medium text-slate-500">Remarks</p>
                  <p className="mt-1 text-slate-700">{order.remarks}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Line Items */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <PackageCheck className="h-4 w-4 text-primary" /> Order Line Items (
              {order.items.length})
            </CardTitle>
            <CardDescription>
              Product, pack and actual purchase price details for this purchase order.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                    <th className="pb-3 font-medium">Product (Catalogue)</th>
                    <th className="pb-3 font-medium">Ordered</th>
                    <th className="pb-3 font-medium">Received</th>
                    <th className="pb-3 font-medium">Balance</th>
                    <th className="pb-3 font-medium">Unit Price</th>
                    <th className="pb-3 font-medium">Line Total</th>
                    <th className="pb-3 font-medium">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((li) => {
                    const item = itemsById[li.itemId];
                    const pack = item?.packs.find((p) => p.id === li.packId);
                    const category = categories.find((c) => c.id === item?.categoryId);
                    const balance = Math.max(0, li.orderedQty - li.receivedQty);
                    return (
                      <tr key={li.id} className="border-b border-slate-50">
                        <td className="py-3">
                          <p className="font-medium text-slate-900">
                            {item?.name ?? li.itemId}
                          </p>
                          <p className="text-xs text-slate-500">
                            {pack ? `${pack.brand} · ${pack.packSize}` : "Standard Pack"} ·{" "}
                            {item?.sku} · {category?.name}
                          </p>
                        </td>
                        <td className="py-3">
                          <p className="font-medium text-slate-900">
                            {formatNumber(li.orderedQty)} packs
                          </p>
                          {item && pack && (
                            <p className="text-xs text-slate-500">
                              {formatNumber(li.orderedQty * pack.factor)} {item.baseUnit}
                            </p>
                          )}
                        </td>
                        <td className="py-3 text-slate-700">
                          {formatNumber(li.receivedQty)} packs
                        </td>
                        <td className="py-3 text-slate-700">{formatNumber(balance)} packs</td>
                        <td className="py-3 text-slate-700">{formatINR(li.unitPrice)}</td>
                        <td className="py-3 font-semibold text-slate-900">
                          {formatINR(li.lineTotal)}
                        </td>
                        <td className="py-3 text-xs text-slate-500">{li.remarks ?? "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={5} className="pt-4 text-right text-xs text-slate-500">
                      Subtotal
                    </td>
                    <td className="pt-4 font-semibold text-slate-900">
                      {formatINR(order.subtotal)}
                    </td>
                    <td />
                  </tr>
                  <tr>
                    <td colSpan={5} className="pt-1 text-right text-xs font-medium text-slate-600">
                      Total Order Amount
                    </td>
                    <td className="pt-1 text-base font-semibold text-primary">
                      {formatINR(order.totalAmount)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Vendor Bill — entry and approval live in the PO workflow */}
        <Card id="vendor-bill">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Receipt className="h-4 w-4 text-primary" /> Vendor Bill
            </CardTitle>
            <CardDescription>
              Invoice entry and approval for this Purchase Order. Approval compares the invoice
              with the accepted goods value (2% tolerance, higher needs Accounts override).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-100 p-3">
                <p className="text-xs text-slate-500">Accepted Goods Value</p>
                <p className="mt-1 text-lg font-semibold text-slate-900">
                  {formatINR(acceptedValue)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-100 p-3">
                <p className="text-xs text-slate-500">Accepted Quantity</p>
                <p className="mt-1 text-lg font-semibold text-slate-900">
                  {formatNumber(acceptedQty)} packs
                </p>
                <p className="text-[11px] text-slate-400">
                  {acceptedReceipts.length} accepted receipt
                  {acceptedReceipts.length === 1 ? "" : "s"}
                </p>
              </div>
              <div className="rounded-lg border border-slate-100 p-3">
                <p className="text-xs text-slate-500">Bill / Payment Status</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {activeBill ? (
                    <>
                      <Badge className={billStatusBadgeClass(activeBill.status)}>
                        {activeBill.status}
                      </Badge>
                      {activeBill.status === "Approved" && billFin && (
                        <Badge className={paymentStatusBadgeClass(billFin.paymentStatus)}>
                          {billFin.paymentStatus}
                        </Badge>
                      )}
                    </>
                  ) : (
                    <span className="text-sm text-slate-500">Not registered</span>
                  )}
                </div>
              </div>
            </div>

            {!activeBill ? (
              acceptedValue <= 0 ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  Receive and accept goods in P4 before registering the vendor invoice.
                  <div className="mt-2">
                    <Link href={`/procurement/receive/${order.id}`}>
                      <Button size="sm" variant="outline">
                        Open P4 Receiving
                      </Button>
                    </Link>
                  </div>
                </div>
              ) : (
                <>
                  {!canRegisterBill && (
                    <ReadOnlyRoleNotice message="Only Purchase Manager, Accounts or Admin can register the vendor bill." />
                  )}
                  <form onSubmit={handleRegisterBill} className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="space-y-1.5">
                        <Label>Vendor Invoice Number</Label>
                        <Input
                          value={billNumber}
                          onChange={(e) => setBillNumber(e.target.value)}
                          placeholder="INV-..."
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Invoice Date</Label>
                        <Input
                          type="date"
                          value={billDate}
                          onChange={(e) => setBillDate(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Due Date</Label>
                        <Input
                          type="date"
                          value={dueDate}
                          onChange={(e) => setDueDate(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Invoice Amount (₹)</Label>
                        <Input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={billedAmount}
                          onChange={(e) => setBilledAmount(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Invoice Notes (optional)</Label>
                      <Input
                        value={billNotes}
                        onChange={(e) => setBillNotes(e.target.value)}
                        placeholder="Freight, tax or invoice remarks..."
                      />
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                      <p className="text-xs text-slate-500">
                        One active invoice per Purchase Order. Duplicate invoice numbers are
                        rejected.
                      </p>
                      <Button
                        type="submit"
                        className="gap-1.5"
                        disabled={
                          !canRegisterBill ||
                          !billNumber.trim() ||
                          !billDate ||
                          !dueDate ||
                          !(Number(billedAmount) > 0)
                        }
                      >
                        <Receipt className="h-4 w-4" /> Register Vendor Bill
                      </Button>
                    </div>
                  </form>
                </>
              )
            ) : (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-lg border border-slate-100 p-3">
                    <p className="text-xs text-slate-500">Invoice Number</p>
                    <p className="mt-1 font-mono text-sm font-semibold text-slate-900">
                      {activeBill.billNumber}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-100 p-3">
                    <p className="text-xs text-slate-500">Invoice Date</p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {activeBill.billDate}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-100 p-3">
                    <p className="text-xs text-slate-500">Invoice Amount</p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {formatINR(activeBill.billedAmount)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-100 p-3">
                    <p className="text-xs text-slate-500">Variance vs Accepted</p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {billVariance && billVariance.variancePct >= 0 ? "+" : ""}
                      {billVariance?.variancePct ?? 0}%
                    </p>
                  </div>
                </div>

                {activeBill.status === "Approved" && billFin && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-slate-100 p-3">
                      <p className="text-xs text-slate-500">Paid</p>
                      <p className="mt-1 text-sm font-semibold text-emerald-700">
                        {formatINR(billFin.totalPaid)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-100 p-3">
                      <p className="text-xs text-slate-500">Remaining Balance</p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {formatINR(billFin.remainingBalance)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-100 p-3">
                      <p className="text-xs text-slate-500">Payment Status</p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {billFin.paymentStatus}
                      </p>
                    </div>
                  </div>
                )}

                {activeBill.overrideReason && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                    <strong>Override reason:</strong> {activeBill.overrideReason}
                  </div>
                )}

                {activeBill.status === "Pending" && (
                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
                    <Button
                      variant="destructive"
                      className="gap-1.5"
                      disabled={!canApproveBill}
                      onClick={() => {
                        setCancelReason("");
                        setConfirmAction("cancel");
                      }}
                    >
                      <XCircle className="h-4 w-4" /> Cancel Bill
                    </Button>
                    {billVariance?.withinTolerance ? (
                      <Button
                        variant="accent"
                        className="gap-1.5"
                        disabled={!canApproveBill}
                        onClick={() => setConfirmAction("approve")}
                      >
                        <CheckCircle2 className="h-4 w-4" /> Approve Bill
                      </Button>
                    ) : (
                      <Link href={`/procurement/bills/${activeBill.id}`}>
                        <Button className="gap-1.5 bg-amber-600 hover:bg-amber-700">
                          <AlertTriangle className="h-4 w-4" /> Review Variance & Approve
                        </Button>
                      </Link>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <p className="text-xs text-slate-500">
                    Registered by {activeBill.createdAt.slice(0, 10)} · Due{" "}
                    {activeBill.dueDate}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/procurement/bills/${activeBill.id}`}>
                      <Button size="sm" variant="outline">
                        Bill Detail (P7)
                      </Button>
                    </Link>
                    {activeBill.status === "Approved" &&
                      ROLE_PERMISSIONS.canRecordPayment(role) &&
                      (billFin?.remainingBalance ?? 0) > 0 && (
                        <Link href={`/procurement/payments?billId=${activeBill.id}`}>
                          <Button size="sm" className="gap-1.5">
                            <CreditCard className="h-3.5 w-3.5" /> Record Payment (P8)
                          </Button>
                        </Link>
                      )}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Approval / cancellation dialogs */}
        <Dialog open={confirmAction !== null} onOpenChange={(o) => !o && setConfirmAction(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {confirmAction === "cancel"
                  ? `Cancel Invoice · ${activeBill?.billNumber ?? ""}`
                  : `Approve Invoice · ${activeBill?.billNumber ?? ""}`}
              </DialogTitle>
              <DialogDescription>
                {confirmAction === "cancel"
                  ? "Cancelling makes the invoice read-only and removes it from payable balances."
                  : `Confirming records that the business owes ${vendor?.name ?? "the vendor"} ${formatINR(
                      activeBill?.billedAmount ?? 0
                    )}.`}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              {confirmAction === "cancel" ? (
                <div className="space-y-1.5">
                  <Label>Cancellation Reason</Label>
                  <Input
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="e.g., Duplicate invoice, wrong rate..."
                    required
                  />
                </div>
              ) : (
                <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-950">
                  Accepted goods {formatINR(activeBill?.receivedAmount ?? 0)} · Invoice{" "}
                  {formatINR(activeBill?.billedAmount ?? 0)} · Variance{" "}
                  {billVariance?.variancePct ?? 0}%
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmAction(null)}>
                Back
              </Button>
              <Button
                variant={confirmAction === "cancel" ? "destructive" : "default"}
                onClick={handleConfirmAction}
                disabled={confirmAction === "cancel" && !cancelReason.trim()}
              >
                {confirmAction === "cancel" ? "Confirm Cancel" : "Confirm Approval"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </RoleAccessGate>
  );
}
