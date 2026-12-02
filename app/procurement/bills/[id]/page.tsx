"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Lock,
  CreditCard,
  FileMinus2,
} from "lucide-react";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import {
  billStatusBadgeClass,
  computeBillFinancials,
  computeBillVariance,
  formatINR,
  paymentStatusBadgeClass,
  ROLE_PERMISSIONS,
} from "@/lib/procurement-utils";
import { cn } from "@/lib/utils";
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

export default function BillDetailPage() {
  const params = useParams();
  const router = useRouter();
  const billId = String(params.id);

  const {
    bills,
    payments,
    creditNotes,
    vendors,
    purchaseRequests,
    purchaseOrders,
    stockIns,
    approveBill,
    cancelBill,
  } = useProcurementStore();
  const role = useCatalogueStore((s) => s.role);

  const bill = bills.find((b) => b.id === billId);
  const vendor = vendors.find((v) => v.id === bill?.vendorId);
  const pr = bill?.requestId
    ? purchaseRequests.find((r) => r.id === bill.requestId)
    : undefined;
  const stockIn = bill?.stockInId
    ? stockIns.find((s) => s.id === bill.stockInId)
    : undefined;
  const po = bill?.poId ? purchaseOrders.find((p) => p.id === bill.poId) : undefined;

  const [confirmMode, setConfirmMode] = useState<null | "approve" | "override" | "cancel">(null);
  const [overrideReason, setOverrideReason] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  if (!bill) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <p className="text-slate-500">Vendor bill not found.</p>
        <Button variant="outline" className="mt-4" onClick={() => router.push("/procurement/bills")}>
          Back to Bill Register
        </Button>
      </div>
    );
  }

  const canApproveRole = ROLE_PERMISSIONS.canApproveBills(role);
  const isReadOnly = bill.status === "Cancelled" || bill.status === "Voided";
  const isPending = bill.status === "Pending";

  const variance = computeBillVariance(bill);
  const fin = computeBillFinancials(bill, payments, creditNotes);

  const handleConfirmAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (confirmMode === "approve") {
      const res = approveBill(bill.id, undefined, role);
      if (!res.ok) setFeedback({ type: "error", message: res.error ?? "Approval failed." });
      else setFeedback({ type: "success", message: `Bill ${bill.billNumber} approved.` });
      setConfirmMode(null);
    } else if (confirmMode === "override") {
      const res = approveBill(bill.id, overrideReason, role);
      if (!res.ok) setFeedback({ type: "error", message: res.error ?? "Override approval failed." });
      else setFeedback({ type: "success", message: `Bill ${bill.billNumber} approved with variance override.` });
      setConfirmMode(null);
    } else if (confirmMode === "cancel") {
      const res = cancelBill(bill.id, cancelReason, role);
      if (!res.ok) setFeedback({ type: "error", message: res.error ?? "Cancellation failed." });
      else setFeedback({ type: "success", message: `Bill ${bill.billNumber} cancelled (now read-only).` });
      setConfirmMode(null);
    }
  };

  return (
    <RoleAccessGate
      screen="P7"
      title="Bill Detail & Approval"
      allowedRolesLabel="Accounts, Owner (View), Admin"
    >
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Link href="/procurement/bills">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-mono text-2xl font-semibold text-slate-900">
                  {bill.billNumber}
                </h2>
                <Badge className={billStatusBadgeClass(bill.status)}>{bill.status}</Badge>
                {bill.status === "Approved" && (
                  <Badge className={paymentStatusBadgeClass(fin.paymentStatus)}>
                    {fin.paymentStatus}
                  </Badge>
                )}
              </div>
              <p className="text-sm text-slate-500">
                Vendor: <strong>{vendor?.name}</strong> · PO: {po?.poNumber ?? "Direct Invoice"} ·
                Invoice Date: {bill.billDate} · Due: {bill.dueDate}
              </p>
            </div>
          </div>

          {bill.status === "Approved" && (
            <div className="flex flex-wrap gap-2">
              {ROLE_PERMISSIONS.canRecordPayment(role) && fin.remainingBalance > 0 && (
                <Link href={`/procurement/payments?billId=${bill.id}`}>
                  <Button className="gap-1.5">
                    <CreditCard className="h-4 w-4" /> Record Payment (P8)
                  </Button>
                </Link>
              )}
              {ROLE_PERMISSIONS.canCreateCreditNote(role) && (
                <Link href={`/procurement/credit-notes?billId=${bill.id}`}>
                  <Button variant="outline" className="gap-1.5">
                    <FileMinus2 className="h-4 w-4" /> Credit Note (P14)
                  </Button>
                </Link>
              )}
            </div>
          )}
        </div>

        {!canApproveRole && (
          <ReadOnlyRoleNotice message="Only Accounts or Admin can approve, override, or cancel vendor bills." />
        )}

        {isReadOnly && (
          <div className="flex items-center gap-2.5 rounded-lg border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-700">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              This bill is <strong>{bill.status}</strong> and strictly read-only.
              {bill.cancelReason && ` Reason: "${bill.cancelReason}"`}
              {bill.voidReason && ` Void Reason: "${bill.voidReason}"`}
            </span>
          </div>
        )}

        <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

        {/* Accepted vs Billed Matching */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Accepted Goods vs Vendor Invoice</CardTitle>
            <CardDescription>
              Compares the accepted goods value recorded in P4 with the vendor&apos;s invoice
              amount.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs font-medium text-slate-500">1. Accepted Goods Value</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">
                  {formatINR(bill.receivedAmount)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {po
                    ? `PO: ${po.poNumber}`
                    : stockIn
                    ? `GRN/DSI: ${stockIn.referenceCode}`
                    : pr
                    ? `Ref: ${pr.code}`
                    : "Accepted goods receipts"}
                </p>
              </div>

              <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
                <p className="text-xs font-medium text-primary">2. Vendor-Billed Amount</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">
                  {formatINR(bill.billedAmount)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Invoice {bill.billNumber}
                </p>
              </div>
            </div>

            {/* Variance Strip */}
            <div
              className={cn(
                "flex flex-col gap-2 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between",
                variance.withinTolerance
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border-amber-200 bg-amber-50 text-amber-900"
              )}
            >
              <div className="flex items-start gap-2.5">
                {variance.withinTolerance ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                )}
                <div>
                  <p className="text-sm font-semibold">
                    {variance.withinTolerance
                      ? "Variance within 2% tolerance — One-click approval permitted"
                      : "Variance exceeds 2% tolerance — Variance override required"}
                  </p>
                  <p className="text-xs opacity-90">
                    Billed vs Accepted Goods: {variance.varianceAmount >= 0 ? "+" : ""}
                    {formatINR(variance.varianceAmount)} ({variance.variancePct >= 0 ? "+" : ""}
                    {variance.variancePct}%)
                  </p>
                </div>
              </div>
              <Badge variant={variance.withinTolerance ? "success" : "warning"}>
                {variance.variancePct >= 0 ? "+" : ""}
                {variance.variancePct}% Variance
              </Badge>
            </div>
          </CardContent>
        </Card>

        {/* Financial & Action Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Approval & Payable Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-100 p-3">
                <p className="text-xs text-slate-500">Billed Amount</p>
                <p className="text-lg font-semibold text-slate-900">{formatINR(bill.billedAmount)}</p>
              </div>
              <div className="rounded-lg border border-slate-100 p-3">
                <p className="text-xs text-slate-500">Credit Notes</p>
                <p className="text-lg font-semibold text-slate-900">-{formatINR(fin.totalCredited)}</p>
              </div>
              <div className="rounded-lg border border-slate-100 p-3">
                <p className="text-xs text-slate-500">Paid to Date</p>
                <p className="text-lg font-semibold text-emerald-700">{formatINR(fin.totalPaid)}</p>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Balance Owed</p>
                <p className="text-lg font-semibold text-slate-900">
                  {bill.status === "Cancelled" || bill.status === "Voided"
                    ? formatINR(0)
                    : formatINR(fin.remainingBalance)}
                </p>
              </div>
            </div>

            {bill.overrideReason && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-sm text-amber-900">
                <strong>Variance Override Reason:</strong> {bill.overrideReason}
              </div>
            )}

            {isPending && (
              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
                <Button
                  variant="destructive"
                  className="gap-1.5"
                  disabled={!canApproveRole}
                  onClick={() => {
                    setCancelReason("");
                    setConfirmMode("cancel");
                  }}
                >
                  <XCircle className="h-4 w-4" /> Cancel Bill
                </Button>

                {variance.withinTolerance ? (
                  <Button
                    variant="accent"
                    className="gap-1.5"
                    disabled={!canApproveRole}
                    onClick={() => setConfirmMode("approve")}
                  >
                    <CheckCircle2 className="h-4 w-4" /> Approve Bill
                  </Button>
                ) : (
                  <Button
                    className="gap-1.5 bg-amber-600 hover:bg-amber-700"
                    disabled={!canApproveRole}
                    onClick={() => {
                      setOverrideReason("");
                      setConfirmMode("override");
                    }}
                  >
                    <AlertTriangle className="h-4 w-4" /> Approve with Variance Override
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Confirmation Dialogs */}
        <Dialog open={confirmMode !== null} onOpenChange={(o) => !o && setConfirmMode(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {confirmMode === "approve"
                  ? `Confirm Bill Approval · ${bill.billNumber}`
                  : confirmMode === "override"
                  ? `Confirm Variance Override Approval · ${bill.billNumber}`
                  : `Cancel Vendor Bill · ${bill.billNumber}`}
              </DialogTitle>
              <DialogDescription>
                {confirmMode === "cancel"
                  ? "Cancelling makes this bill permanently read-only and removes it from payable balances."
                  : `Confirming this approval records that the business owes ${vendor?.name ?? "the vendor"} a total of ${formatINR(bill.billedAmount)}.`}
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleConfirmAction} className="space-y-4">
              {confirmMode !== "cancel" && (
                <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">
                  <p className="text-xs uppercase tracking-wide text-blue-700">
                    Payable Confirmation
                  </p>
                  <p className="mt-1 text-base font-semibold">
                    Business owes {vendor?.name}: {formatINR(bill.billedAmount)}
                  </p>
                  <p className="mt-1 text-xs text-blue-800">
                    Variance vs Accepted Goods: {variance.varianceAmount >= 0 ? "+" : ""}
                    {formatINR(variance.varianceAmount)} ({variance.variancePct}%)
                  </p>
                </div>
              )}

              {confirmMode === "override" && (
                <div className="space-y-1.5">
                  <Label>Variance Override Justification (Required above 2%)</Label>
                  <Input
                    placeholder="Explain why variance above 2% is approved..."
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    required
                  />
                </div>
              )}

              {confirmMode === "cancel" && (
                <div className="space-y-1.5">
                  <Label>Cancellation Reason</Label>
                  <Input
                    placeholder="e.g., Duplicate invoice, incorrect tax/rate..."
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    required
                  />
                </div>
              )}

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setConfirmMode(null)}>
                  Back
                </Button>
                <Button
                  type="submit"
                  variant={confirmMode === "cancel" ? "destructive" : "default"}
                  disabled={
                    (confirmMode === "override" && !overrideReason.trim()) ||
                    (confirmMode === "cancel" && !cancelReason.trim())
                  }
                >
                  {confirmMode === "cancel" ? "Confirm Cancel Bill" : "Confirm Approval"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </RoleAccessGate>
  );
}
