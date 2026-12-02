"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CopyCheck,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Eye,
  ShieldAlert,
} from "lucide-react";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import {
  billStatusBadgeClass,
  formatINR,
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DuplicateBillResolution, VendorBill } from "@/types/procurement";

export default function DuplicateBillReviewPage() {
  const {
    duplicatePairs,
    bills,
    vendors,
    purchaseRequests,
    auditLogs,
    voidDuplicateBill,
    keepDuplicateBill,
  } = useProcurementStore();
  const role = useCatalogueStore((s) => s.role);

  const [filter, setFilter] = useState<"pending" | "voided" | "kept" | "all">("pending");
  const [voidModal, setVoidModal] = useState<{
    pair: DuplicateBillResolution;
    bill: VendorBill;
  } | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [keepModal, setKeepModal] = useState<DuplicateBillResolution | null>(null);
  const [keepNote, setKeepNote] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const canManage = ROLE_PERMISSIONS.canManageDuplicates(role);

  const filteredPairs =
    filter === "all"
      ? duplicatePairs
      : duplicatePairs.filter((p) => p.status === filter);

  const dupAuditLogs = auditLogs
    .filter((l) => l.entityType === "bill")
    .slice(0, 8);

  const handleConfirmVoid = (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidModal) return;
    const res = voidDuplicateBill(voidModal.pair.id, voidModal.bill.id, voidReason, role);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Failed to void duplicate bill." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Bill ${voidModal.bill.billNumber} voided with reversing entry. Financial history preserved.`,
    });
    setVoidModal(null);
    setVoidReason("");
  };

  const handleConfirmKeep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!keepModal) return;
    const res = keepDuplicateBill(keepModal.id, keepNote, role);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Failed to keep bill." });
      return;
    }
    setFeedback({
      type: "success",
      message: "Duplicate alert resolved and both bills retained.",
    });
    setKeepModal(null);
    setKeepNote("");
  };

  const renderBillColumn = (
    label: string,
    bill: VendorBill | undefined,
    pair: DuplicateBillResolution
  ) => {
    if (!bill) return null;
    const vendor = vendors.find((v) => v.id === bill.vendorId);
    const pr = bill.requestId
      ? purchaseRequests.find((r) => r.id === bill.requestId)
      : undefined;
    const isVoided = bill.status === "Voided";
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            {label}
          </span>
          <Badge className={billStatusBadgeClass(bill.status)}>{bill.status}</Badge>
        </div>
        <div>
          <p className="font-mono text-base font-semibold text-slate-900">{bill.billNumber}</p>
          <p className="text-xs text-slate-500">{vendor?.name}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <p className="text-slate-400">Bill Date</p>
            <p className="font-medium text-slate-800">{bill.billDate}</p>
          </div>
          <div>
            <p className="text-slate-400">Billed Amount</p>
            <p className="font-semibold text-slate-900">{formatINR(bill.billedAmount)}</p>
          </div>
          <div>
            <p className="text-slate-400">Linked Ref</p>
            <p className="font-medium text-slate-800">{pr?.code ?? bill.stockInId ?? "Manual"}</p>
          </div>
          <div>
            <p className="text-slate-400">Logged At</p>
            <p className="font-medium text-slate-800">{bill.createdAt.slice(0, 10)}</p>
          </div>
        </div>
        {bill.voidReason && (
          <p className="rounded bg-red-50 p-2 text-xs text-red-700">
            Voided: {bill.voidReason}
          </p>
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          <Link href={`/procurement/bills/${bill.id}`}>
            <Button variant="outline" size="sm" className="gap-1">
              <Eye className="h-3.5 w-3.5" /> Review Details
            </Button>
          </Link>
          {pair.status === "pending" && !isVoided && (
            <Button
              variant="destructive"
              size="sm"
              className="gap-1"
              disabled={!canManage}
              onClick={() => {
                setVoidReason("");
                setVoidModal({ pair, bill });
              }}
            >
              <Ban className="h-3.5 w-3.5" /> Void with Reason
            </Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <RoleAccessGate
      screen="P13"
      title="Duplicate Bill Review"
      allowedRolesLabel="Accounts, Admin"
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-2xl font-semibold text-slate-900">
              Duplicate Bill Review
            </h2>
            <p className="text-sm text-slate-500">
              Compare suspected duplicate vendor bills side by side. Voiding creates a reversing entry and never deletes financial records.
            </p>
          </div>
          <Badge variant="outline" className="w-fit gap-1.5">
            <ShieldAlert className="h-3.5 w-3.5 text-primary" />
            Non-destructive audit trail
          </Badge>
        </div>

        {!canManage && (
          <ReadOnlyRoleNotice message="Only Accounts or Admin can void or resolve duplicate bills." />
        )}

        <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

        <div className="flex flex-wrap gap-2">
          {(["pending", "voided", "kept", "all"] as const).map((f) => (
            <Button
              key={f}
              variant={filter === f ? "default" : "outline"}
              size="sm"
              className="capitalize"
              onClick={() => setFilter(f)}
            >
              {f}
            </Button>
          ))}
        </div>

        <div className="space-y-4">
          {filteredPairs.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-slate-400">
                No duplicate bill pairs in this filter.
              </CardContent>
            </Card>
          ) : (
            filteredPairs.map((pair) => {
              const billA = bills.find((b) => b.id === pair.billIdA);
              const billB = bills.find((b) => b.id === pair.billIdB);
              return (
                <Card key={pair.id}>
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                        <CardTitle className="text-base">Suspected Duplicate Pair</CardTitle>
                      </div>
                      <Badge
                        variant={
                          pair.status === "pending"
                            ? "warning"
                            : pair.status === "voided"
                            ? "destructive"
                            : "success"
                        }
                      >
                        {pair.status}
                      </Badge>
                    </div>
                    <CardDescription>{pair.reason}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid gap-4 md:grid-cols-2">
                      {renderBillColumn("Original / Bill A", billA, pair)}
                      {renderBillColumn("Suspected Duplicate / Bill B", billB, pair)}
                    </div>

                    {pair.status === "pending" ? (
                      <div className="flex justify-end border-t border-slate-100 pt-3">
                        <Button
                          variant="outline"
                          className="gap-1.5"
                          disabled={!canManage}
                          onClick={() => {
                            setKeepNote("");
                            setKeepModal(pair);
                          }}
                        >
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Keep Both Bills (Not Duplicate)
                        </Button>
                      </div>
                    ) : (
                      pair.resolutionNote && (
                        <p className="text-xs text-slate-600">
                          <strong>Resolution:</strong> {pair.resolutionNote} ({pair.resolvedBy})
                        </p>
                      )
                    )}
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>

        {/* Audit Trail */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CopyCheck className="h-4 w-4 text-primary" /> Financial Audit Trail
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {dupAuditLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-100 bg-slate-50/50 px-3 py-2"
              >
                <div>
                  <span className="font-semibold text-slate-800">{log.action}</span>
                  <span className="mx-2 text-slate-300">·</span>
                  <span className="text-slate-600">{log.details}</span>
                </div>
                <span className="text-slate-400">
                  {log.actorRole} · {log.createdAt.slice(0, 10)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Void Confirmation Dialog */}
        <Dialog open={Boolean(voidModal)} onOpenChange={(o) => !o && setVoidModal(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Confirm Void · {voidModal?.bill.billNumber}</DialogTitle>
              <DialogDescription>
                Accounts confirmation required. Voiding marks this bill as Voided, creates a reversing entry on the vendor statement if previously approved, and permanently preserves the record in the audit trail.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleConfirmVoid} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Void Reason (Mandatory)</Label>
                <Input
                  placeholder="e.g., Duplicate submission of INV-..."
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  required
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setVoidModal(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="destructive" disabled={!voidReason.trim()}>
                  Confirm Void & Create Reversal
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Keep Bill Dialog */}
        <Dialog open={Boolean(keepModal)} onOpenChange={(o) => !o && setKeepModal(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Keep Both Bills</DialogTitle>
              <DialogDescription>
                Confirm both bills represent separate legitimate deliveries or services.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleConfirmKeep} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Verification Note</Label>
                <Input
                  placeholder="e.g., Separate morning and evening deliveries verified via challans"
                  value={keepNote}
                  onChange={(e) => setKeepNote(e.target.value)}
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setKeepModal(null)}>
                  Cancel
                </Button>
                <Button type="submit">Keep Bills</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </RoleAccessGate>
  );
}
