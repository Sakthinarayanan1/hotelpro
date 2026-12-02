"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { FileMinus2, Plus, Search, Lock } from "lucide-react";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import {
  computeBillFinancials,
  formatINR,
  ROLE_PERMISSIONS,
  round2,
} from "@/lib/procurement-utils";
import { RoleAccessGate, ReadOnlyRoleNotice } from "@/components/procurement/RoleAccessCard";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CreditNoteReasonType, PaymentMode } from "@/types/procurement";

const REASON_TYPES: CreditNoteReasonType[] = [
  "Returned Goods",
  "Price Correction",
  "Damaged / Short Supply",
  "Quality Issue",
];

const REFUND_MODES: PaymentMode[] = [
  "Bank Transfer (NEFT)",
  "RTGS",
  "UPI",
  "Cheque",
  "Cash",
];

function CreditNoteContent() {
  const searchParams = useSearchParams();
  const queryBillId = searchParams.get("billId") ?? "";

  const {
    bills,
    payments,
    creditNotes,
    vendors,
    createCreditNote,
  } = useProcurementStore();
  const role = useCatalogueStore((s) => s.role);

  const approvedBills = useMemo(
    () => bills.filter((b) => b.status === "Approved"),
    [bills]
  );

  const [billId, setBillId] = useState(queryBillId || approvedBills[0]?.id || "");
  const [date, setDate] = useState("2026-11-28");
  const [reasonType, setReasonType] = useState<CreditNoteReasonType>("Returned Goods");
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState("");
  const [refundRecorded, setRefundRecorded] = useState(false);
  const [refundMode, setRefundMode] = useState<PaymentMode>("Bank Transfer (NEFT)");
  const [refundRef, setRefundRef] = useState("");
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  useEffect(() => {
    if (queryBillId) setBillId(queryBillId);
  }, [queryBillId]);

  const canCreate = ROLE_PERMISSIONS.canCreateCreditNote(role);
  const selectedBill = bills.find((b) => b.id === billId);
  const selectedVendor = vendors.find((v) => v.id === selectedBill?.vendorId);
  const selectedFin = selectedBill
    ? computeBillFinancials(selectedBill, payments, creditNotes)
    : null;
  const maxCreditable = selectedBill && selectedFin
    ? round2(selectedBill.billedAmount - selectedFin.totalCredited)
    : 0;

  const filteredCNs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return creditNotes
      .filter((cn) => {
        if (!q) return true;
        const v = vendors.find((ven) => ven.id === cn.vendorId);
        const b = bills.find((bill) => bill.id === cn.billId);
        return (
          cn.creditNoteNumber.toLowerCase().includes(q) ||
          (v?.name.toLowerCase().includes(q) ?? false) ||
          (b?.billNumber.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [creditNotes, vendors, bills, search]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createCreditNote(
      {
        billId,
        date,
        reasonType,
        reason,
        amount: Number(amount),
        refundRecorded,
        refundMode: refundRecorded ? refundMode : undefined,
        refundReference: refundRecorded ? refundRef : undefined,
      },
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Failed to create credit note." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Credit Note ${res.code} created. Original bill preserved unchanged; vendor balance reversed.`,
    });
    setAmount("");
    setReason("");
    setRefundRef("");
  };

  return (
    <RoleAccessGate
      screen="P14"
      title="Credit Note & Refund"
      allowedRolesLabel="Accounts, Admin"
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-2xl font-semibold text-slate-900">
              Credit Notes & Vendor Refunds
            </h2>
            <p className="text-sm text-slate-500">
              Issue credit notes for returned goods or price corrections. Never edits the original bill; reverses vendor balance in P9.
            </p>
          </div>
          <Link href="/procurement/vendors/statements">
            <Button variant="outline">View Vendor Statements (P9)</Button>
          </Link>
        </div>

        {!canCreate && (
          <ReadOnlyRoleNotice message="Only Accounts or Admin can issue credit notes." />
        )}

        <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

        {/* Create Credit Note Form */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileMinus2 className="h-4 w-4 text-primary" /> Issue New Credit Note
            </CardTitle>
            <CardDescription className="flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5" /> Original bill figures remain immutable; credit notes post as separate ledger entries.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-1.5 md:col-span-2">
                  <Label>Approved Vendor Bill</Label>
                  <Select value={billId} onValueChange={setBillId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select approved bill..." />
                    </SelectTrigger>
                    <SelectContent>
                      {approvedBills.map((b) => {
                        const v = vendors.find((ven) => ven.id === b.vendorId);
                        return (
                          <SelectItem key={b.id} value={b.id}>
                            {b.billNumber} · {v?.name} · Billed {formatINR(b.billedAmount)}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  {selectedBill && (
                    <p className="text-xs text-slate-500">
                      Vendor: <strong>{selectedVendor?.name}</strong> · Max Creditable:{" "}
                      <strong>{formatINR(maxCreditable)}</strong>
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Credit Note Date</Label>
                  <Input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Reason Category</Label>
                  <Select
                    value={reasonType}
                    onValueChange={(v) => setReasonType(v as CreditNoteReasonType)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {REASON_TYPES.map((rt) => (
                        <SelectItem key={rt} value={rt}>
                          {rt}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Credit Amount (₹)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={maxCreditable}
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Detailed Reason / Remarks</Label>
                  <Input
                    placeholder="e.g., 3 damaged packs returned..."
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    required
                  />
                </div>
              </div>

              {/* Refund option */}
              <div className="rounded-lg border border-slate-200 p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-800">
                      Record Direct Refund from Vendor
                    </p>
                    <p className="text-xs text-slate-500">
                      Enable if vendor transferred cash/bank refund rather than adjusting future bills
                    </p>
                  </div>
                  <Switch checked={refundRecorded} onCheckedChange={setRefundRecorded} />
                </div>

                {refundRecorded && (
                  <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Refund Mode</Label>
                      <Select
                        value={refundMode}
                        onValueChange={(v) => setRefundMode(v as PaymentMode)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {REFUND_MODES.map((m) => (
                            <SelectItem key={m} value={m}>
                              {m}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Refund Reference / UTR</Label>
                      <Input
                        placeholder="e.g., REF-NEFT-8821"
                        value={refundRef}
                        onChange={(e) => setRefundRef(e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  className="gap-2"
                  disabled={!canCreate || !billId || !(Number(amount) > 0) || !reason.trim()}
                >
                  <Plus className="h-4 w-4" /> Issue Credit Note
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Credit Note History */}
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">
                Credit Note History ({filteredCNs.length})
              </CardTitle>
              <CardDescription>Complete immutable credit & refund history.</CardDescription>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Search CN, bill, vendor..."
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                    <th className="pb-3 font-medium">CN Number</th>
                    <th className="pb-3 font-medium">Date</th>
                    <th className="pb-3 font-medium">Vendor</th>
                    <th className="pb-3 font-medium">Linked Bill</th>
                    <th className="pb-3 font-medium">Reason</th>
                    <th className="pb-3 font-medium">Refund</th>
                    <th className="pb-3 text-right font-medium">Credit Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCNs.map((cn) => {
                    const vendor = vendors.find((v) => v.id === cn.vendorId);
                    const bill = bills.find((b) => b.id === cn.billId);
                    return (
                      <tr key={cn.id} className="border-b border-slate-50">
                        <td className="py-3 font-mono text-xs font-semibold text-primary">
                          {cn.creditNoteNumber}
                        </td>
                        <td className="py-3 text-slate-600">{cn.date}</td>
                        <td className="py-3 font-medium text-slate-900">{vendor?.name}</td>
                        <td className="py-3 font-mono text-xs text-slate-600">
                          {bill ? (
                            <Link href={`/procurement/bills/${bill.id}`} className="hover:underline">
                              {bill.billNumber}
                            </Link>
                          ) : (
                            cn.billId
                          )}
                        </td>
                        <td className="py-3">
                          <Badge variant="outline" className="mr-1.5 text-[10px]">
                            {cn.reasonType}
                          </Badge>
                          <span className="text-xs text-slate-600">{cn.reason}</span>
                        </td>
                        <td className="py-3 text-xs text-slate-600">
                          {cn.refundRecorded
                            ? `${cn.refundMode} (${cn.refundReference || "Recorded"})`
                            : "Balance Adjustment"}
                        </td>
                        <td className="py-3 text-right font-semibold text-emerald-700">
                          -{formatINR(cn.amount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </RoleAccessGate>
  );
}

export default function CreditNotesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading credit notes...</div>}>
      <CreditNoteContent />
    </Suspense>
  );
}
