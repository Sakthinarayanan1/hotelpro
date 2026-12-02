"use client";

import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { useProcurementStore } from "@/store/useProcurementStore";
import { computeVendorStatement, formatINR } from "@/lib/procurement-utils";
import { cn } from "@/lib/utils";
import { RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default function IndividualVendorStatementPage() {
  const params = useParams();
  const router = useRouter();
  const vendorId = String(params.vendorId);

  const { vendors, bills, payments, creditNotes } = useProcurementStore();
  const vendor = vendors.find((v) => v.id === vendorId);

  if (!vendor) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <p className="text-slate-500">Vendor not found.</p>
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => router.push("/procurement/vendors/statements")}
        >
          Back to Vendor Statements
        </Button>
      </div>
    );
  }

  const statement = computeVendorStatement(vendor.id, bills, payments, creditNotes);

  return (
    <RoleAccessGate
      screen="P9"
      title="Vendor Statement"
      allowedRolesLabel="Accounts, Owner, Admin"
    >
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
          <div className="flex items-center gap-3">
            <Link href="/procurement/vendors/statements">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <h2 className="font-heading text-2xl font-semibold text-slate-900">
                {vendor.name} · Statement
              </h2>
              <p className="text-sm text-slate-500">
                {vendor.code} · GSTIN: {vendor.gstin} · {vendor.paymentTerms}
              </p>
            </div>
          </div>
          <Button className="gap-2" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print Vendor Statement
          </Button>
        </div>

        {/* Print Header */}
        <div className="hidden border-b border-slate-300 pb-4 print:block">
          <h1 className="font-heading text-2xl font-bold text-slate-900">
            HotelPro · Vendor Account Statement
          </h1>
          <p className="text-sm text-slate-700">
            Vendor: {vendor.name} ({vendor.code}) · GSTIN: {vendor.gstin}
          </p>
          <p className="text-xs text-slate-500">{vendor.address}</p>
        </div>

        {/* Summary Cards */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-slate-500">Total Billed (Approved)</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">
                {formatINR(statement.totalBilled)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-slate-500">Total Paid (incl. Credits & Reversals)</p>
              <p className="mt-1 text-2xl font-semibold text-emerald-700">
                {formatINR(
                  statement.totalPaid + statement.totalCredited + statement.totalVoided
                )}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-slate-500">
                Outstanding Balance (Positive = Business Owes Vendor)
              </p>
              <p
                className={cn(
                  "mt-1 text-2xl font-semibold",
                  statement.outstandingBalance > 0 ? "text-amber-700" : "text-emerald-700"
                )}
              >
                {formatINR(statement.outstandingBalance)}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Ledger Table */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Statement Ledger</CardTitle>
            <CardDescription>
              Same-day bills appear before payments. Credit increases balance owed; Debit reduces balance owed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                    <th className="pb-3 font-medium">Date</th>
                    <th className="pb-3 font-medium">Type</th>
                    <th className="pb-3 font-medium">Reference</th>
                    <th className="pb-3 font-medium">Description</th>
                    <th className="pb-3 text-right font-medium">Debit (Paid/Credit)</th>
                    <th className="pb-3 text-right font-medium">Credit (Billed)</th>
                    <th className="pb-3 text-right font-medium">Running Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {statement.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        No approved bills, payments, or credit notes recorded for this vendor yet.
                      </td>
                    </tr>
                  ) : (
                    statement.rows.map((row) => (
                      <tr key={row.id} className="border-b border-slate-50">
                        <td className="py-3 text-slate-600">{row.date}</td>
                        <td className="py-3">
                          <Badge
                            variant={
                              row.type === "Bill"
                                ? "secondary"
                                : row.type === "Payment"
                                ? "success"
                                : row.type === "Credit Note"
                                ? "outline"
                                : "destructive"
                            }
                          >
                            {row.type}
                          </Badge>
                        </td>
                        <td className="py-3 font-mono text-xs font-medium text-slate-800">
                          {row.reference}
                        </td>
                        <td className="py-3 text-slate-600">{row.description}</td>
                        <td className="py-3 text-right text-emerald-700">
                          {row.debit > 0 ? formatINR(row.debit) : "—"}
                        </td>
                        <td className="py-3 text-right text-slate-900">
                          {row.credit > 0 ? formatINR(row.credit) : "—"}
                        </td>
                        <td className="py-3 text-right font-semibold text-slate-900">
                          {formatINR(row.runningBalance)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </RoleAccessGate>
  );
}
