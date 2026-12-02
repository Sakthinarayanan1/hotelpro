"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CreditCard, CheckCircle2, Lock, Banknote } from "lucide-react";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import {
  computeBillFinancials,
  formatINR,
  paymentStatusBadgeClass,
  ROLE_PERMISSIONS,
} from "@/lib/procurement-utils";
import { RoleAccessGate, ReadOnlyRoleNotice } from "@/components/procurement/RoleAccessCard";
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
import { PaymentMode } from "@/types/procurement";

const PAYMENT_MODES: PaymentMode[] = [
  "Bank Transfer (NEFT)",
  "RTGS",
  "UPI",
  "Cheque",
  "Cash",
];

function RecordVendorPaymentContent() {
  const searchParams = useSearchParams();
  const queryBillId = searchParams.get("billId") ?? "";

  const { bills, payments, creditNotes, vendors, purchaseOrders, recordPayment } =
    useProcurementStore();
  const role = useCatalogueStore((s) => s.role);

  const approvedBills = useMemo(
    () =>
      bills
        .filter((b) => b.status === "Approved")
        .sort((a, b) => b.billDate.localeCompare(a.billDate)),
    [bills]
  );

  const [selectedBillId, setSelectedBillId] = useState<string>(
    queryBillId || approvedBills[0]?.id || ""
  );
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState("2026-11-28");
  const [mode, setMode] = useState<PaymentMode>("Bank Transfer (NEFT)");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  useEffect(() => {
    if (queryBillId) setSelectedBillId(queryBillId);
  }, [queryBillId]);

  const canRecord = ROLE_PERMISSIONS.canRecordPayment(role);
  const selectedBill = bills.find((b) => b.id === selectedBillId);
  const selectedVendor = vendors.find((v) => v.id === selectedBill?.vendorId);
  const fin = selectedBill
    ? computeBillFinancials(selectedBill, payments, creditNotes)
    : null;

  const billPayments = useMemo(
    () =>
      payments
        .filter((p) => p.billId === selectedBillId)
        .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate) || b.createdAt.localeCompare(a.createdAt)),
    [payments, selectedBillId]
  );

  const isEligibleForPayment = selectedBill?.status === "Approved";

  const handlePayFullBalance = () => {
    if (fin && fin.remainingBalance > 0) {
      setAmount(String(fin.remainingBalance));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBill) return;
    const res = recordPayment(
      {
        billId: selectedBill.id,
        amount: Number(amount),
        paymentDate,
        mode,
        reference,
        notes,
      },
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Failed to record payment." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Recorded payment of ${formatINR(Number(amount))} against ${selectedBill.billNumber}. Payment status recalculated automatically.`,
    });
    setAmount("");
    setReference("");
    setNotes("");
  };

  return (
    <RoleAccessGate
      screen="P8"
      title="Record Vendor Payment"
      allowedRolesLabel="Accounts, Admin"
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-2xl font-semibold text-slate-900">
              Record Vendor Payment
            </h2>
            <p className="text-sm text-slate-500">
              Record full or partial payments for approved bills. Payment status updates automatically.
            </p>
          </div>
          <Link href="/procurement/vendors/statements">
            <Button variant="outline">Vendor Statements (P9)</Button>
          </Link>
        </div>

        {!canRecord && (
          <ReadOnlyRoleNotice message="Only Accounts or Admin can record vendor payments." />
        )}

        <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

        {/* Approved bills ready for payment */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Approved Bills ({approvedBills.length})
            </CardTitle>
            <CardDescription>
              Only approved vendor bills are payable. Select a bill to record a full or partial
              payment.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                    <th className="pb-3 pr-3 font-medium">Bill Number</th>
                    <th className="pb-3 pr-3 font-medium">PO Number</th>
                    <th className="pb-3 pr-3 font-medium">Vendor</th>
                    <th className="pb-3 pr-3 font-medium">Invoice Date</th>
                    <th className="pb-3 pr-3 font-medium">Approved Amount</th>
                    <th className="pb-3 pr-3 font-medium">Paid Amount</th>
                    <th className="pb-3 pr-3 font-medium">Remaining</th>
                    <th className="pb-3 pr-3 font-medium">Status</th>
                    <th className="pb-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {approvedBills.map((bill) => {
                    const vendor = vendors.find((v) => v.id === bill.vendorId);
                    const po = bill.poId
                      ? purchaseOrders.find((p) => p.id === bill.poId)
                      : undefined;
                    const bf = computeBillFinancials(bill, payments, creditNotes);
                    const selected = bill.id === selectedBillId;
                    return (
                      <tr
                        key={bill.id}
                        className={
                          selected
                            ? "border-b border-slate-50 bg-primary/5"
                            : "border-b border-slate-50 hover:bg-slate-50/70"
                        }
                      >
                        <td className="py-3 pr-3 font-mono text-xs font-semibold text-primary">
                          {bill.billNumber}
                        </td>
                        <td className="py-3 pr-3 font-mono text-xs text-slate-700">
                          {po?.poNumber ?? "Direct Invoice"}
                        </td>
                        <td className="py-3 pr-3 font-medium text-slate-900">{vendor?.name}</td>
                        <td className="py-3 pr-3 text-slate-600">{bill.billDate}</td>
                        <td className="py-3 pr-3 font-semibold text-slate-900">
                          {formatINR(bill.billedAmount)}
                        </td>
                        <td className="py-3 pr-3 text-emerald-700">
                          {formatINR(bf.totalPaid)}
                        </td>
                        <td className="py-3 pr-3 font-semibold text-slate-900">
                          {formatINR(bf.remainingBalance)}
                        </td>
                        <td className="py-3 pr-3">
                          <Badge className={paymentStatusBadgeClass(bf.paymentStatus)}>
                            {bf.paymentStatus}
                          </Badge>
                        </td>
                        <td className="py-3 text-right">
                          <Button
                            size="sm"
                            variant={selected ? "default" : "outline"}
                            onClick={() => setSelectedBillId(bill.id)}
                          >
                            {selected ? "Selected" : "Select"}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Approved Bill Selector */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Select Approved Vendor Bill</CardTitle>
            <CardDescription>
              Only bills with Approved status can receive payments.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Select value={selectedBillId} onValueChange={setSelectedBillId}>
              <SelectTrigger>
                <SelectValue placeholder="Select an approved bill..." />
              </SelectTrigger>
              <SelectContent>
                {approvedBills.map((b) => {
                  const v = vendors.find((ven) => ven.id === b.vendorId);
                  const bf = computeBillFinancials(b, payments, creditNotes);
                  return (
                    <SelectItem key={b.id} value={b.id}>
                      {b.billNumber} · {v?.name} · Bal: {formatINR(bf.remainingBalance)} ({bf.paymentStatus})
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>

            {selectedBill && fin && (
              <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-5">
                <div>
                  <p className="text-xs text-slate-500">Vendor</p>
                  <p className="font-semibold text-slate-900">{selectedVendor?.name}</p>
                  <p className="text-xs text-slate-500">{selectedBill.billDate}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Total Bill Amount</p>
                  <p className="font-semibold text-slate-900">
                    {formatINR(selectedBill.billedAmount)}
                  </p>
                  {fin.totalCredited > 0 && (
                    <p className="text-xs text-emerald-700">
                      Credits: -{formatINR(fin.totalCredited)}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-xs text-slate-500">Paid So Far</p>
                  <p className="font-semibold text-emerald-700">{formatINR(fin.totalPaid)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Remaining Balance</p>
                  <p className="text-lg font-semibold text-slate-900">
                    {formatINR(fin.remainingBalance)}
                  </p>
                </div>
                <div>
                  <p className="mb-1 flex items-center gap-1 text-xs text-slate-500">
                    Payment Status <Lock className="h-3 w-3" />
                  </p>
                  <Badge className={paymentStatusBadgeClass(fin.paymentStatus)}>
                    {fin.paymentStatus}
                  </Badge>
                  <p className="mt-1 text-[10px] text-slate-400">Auto-calculated</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {selectedBill && fin && (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Payment Form */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CreditCard className="h-4 w-4 text-primary" /> Enter Payment
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!isEligibleForPayment ? (
                  <p className="text-sm text-amber-700">
                    Only Approved bills can receive payments. Current status: {selectedBill.status}.
                  </p>
                ) : fin.remainingBalance <= 0.01 ? (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                    <CheckCircle2 className="h-5 w-5 shrink-0" />
                    <span>This bill is fully Paid. No remaining balance due.</span>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label>Payment Amount (₹)</Label>
                        <Button
                          type="button"
                          variant="link"
                          size="sm"
                          className="h-auto p-0 text-xs"
                          onClick={handlePayFullBalance}
                        >
                          Pay Full Balance ({formatINR(fin.remainingBalance)})
                        </Button>
                      </div>
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        max={fin.remainingBalance}
                        placeholder="0.00"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        required
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label>Payment Date</Label>
                        <Input
                          type="date"
                          value={paymentDate}
                          onChange={(e) => setPaymentDate(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Payment Mode</Label>
                        <Select value={mode} onValueChange={(v) => setMode(v as PaymentMode)}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {PAYMENT_MODES.map((m) => (
                              <SelectItem key={m} value={m}>
                                {m}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label>Transaction Reference / UTR / Cheque No.</Label>
                      <Input
                        placeholder="e.g., NEFT-HDFC-781234"
                        value={reference}
                        onChange={(e) => setReference(e.target.value)}
                        required
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label>Notes (optional)</Label>
                      <Input
                        placeholder="Partial settlement or remarks..."
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                      />
                    </div>

                    <Button
                      type="submit"
                      className="w-full gap-2"
                      disabled={!canRecord || !(Number(amount) > 0) || !reference.trim()}
                    >
                      <Banknote className="h-4 w-4" /> Record Payment
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>

            {/* Payment History */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Payment History ({billPayments.length})
                </CardTitle>
                <CardDescription>
                  Recorded settlements for {selectedBill.billNumber}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {billPayments.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-400">
                    No payments recorded for this bill yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                          <th className="pb-2.5 font-medium">Date</th>
                          <th className="pb-2.5 font-medium">Mode</th>
                          <th className="pb-2.5 font-medium">Reference</th>
                          <th className="pb-2.5 text-right font-medium">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {billPayments.map((p) => (
                          <tr key={p.id} className="border-b border-slate-50">
                            <td className="py-2.5 text-slate-600">{p.paymentDate}</td>
                            <td className="py-2.5 text-slate-800">{p.mode}</td>
                            <td className="py-2.5 font-mono text-xs text-slate-600">
                              {p.reference}
                            </td>
                            <td className="py-2.5 text-right font-semibold text-emerald-700">
                              {formatINR(p.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </RoleAccessGate>
  );
}

export default function RecordVendorPaymentPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading payment screen...</div>}>
      <RecordVendorPaymentContent />
    </Suspense>
  );
}
