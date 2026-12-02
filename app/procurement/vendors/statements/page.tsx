"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, BookOpen, IndianRupee, ArrowRight } from "lucide-react";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { canPerform } from "@/lib/permissions";
import { computeVendorStatement, formatINR } from "@/lib/procurement-utils";
import { cn } from "@/lib/utils";
import { RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default function VendorStatementsListPage() {
  const { vendors, bills, payments, creditNotes } = useProcurementStore();
  const role = useCatalogueStore((s) => s.role);
  const canRecordPayment = canPerform(role, "payment.record");
  const [search, setSearch] = useState("");

  const vendorSummaries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vendors
      .filter(
        (v) =>
          !q ||
          v.name.toLowerCase().includes(q) ||
          v.code.toLowerCase().includes(q)
      )
      .map((vendor) => ({
        vendor,
        statement: computeVendorStatement(vendor.id, bills, payments, creditNotes),
      }))
      .sort((a, b) => b.statement.outstandingBalance - a.statement.outstandingBalance);
  }, [vendors, bills, payments, creditNotes, search]);

  const totals = useMemo(() => {
    return vendorSummaries.reduce(
      (acc, s) => ({
        billed: acc.billed + s.statement.totalBilled,
        paid: acc.paid + s.statement.totalPaid + s.statement.totalCredited,
        outstanding: acc.outstanding + s.statement.outstandingBalance,
      }),
      { billed: 0, paid: 0, outstanding: 0 }
    );
  }, [vendorSummaries]);

  return (
    <RoleAccessGate
      screen="P9"
      title="Vendor List & Statement"
      allowedRolesLabel="Accounts, Owner, Admin"
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-2xl font-semibold text-slate-900">
              Vendor List & Statements
            </h2>
            <p className="text-sm text-slate-500">
              Accounts payable balances by vendor. Positive balance indicates amount owed to the vendor.
            </p>
          </div>
          {canRecordPayment && (
            <Link href="/procurement/payments">
              <Button variant="outline">Record Payment (P8)</Button>
            </Link>
          )}
        </div>

        {/* Summary KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardContent className="flex items-center gap-4 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <IndianRupee className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs text-slate-500">Total Approved Billed</p>
                <p className="text-xl font-semibold text-slate-900">{formatINR(totals.billed)}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center gap-4 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <IndianRupee className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs text-slate-500">Total Settled (Paid + Credits)</p>
                <p className="text-xl font-semibold text-emerald-700">{formatINR(totals.paid)}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center gap-4 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                <BookOpen className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs text-slate-500">Total Outstanding Payable</p>
                <p className="text-xl font-semibold text-slate-900">{formatINR(totals.outstanding)}</p>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="relative max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Search vendor name or code..."
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Vendor Balances</CardTitle>
            <CardDescription>
              Select a vendor to view full chronological statement and print ledger.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                    <th className="pb-3 font-medium">Vendor</th>
                    <th className="pb-3 font-medium">Terms</th>
                    <th className="pb-3 text-right font-medium">Total Billed</th>
                    <th className="pb-3 text-right font-medium">Total Paid</th>
                    <th className="pb-3 text-right font-medium">Credits / Void</th>
                    <th className="pb-3 text-right font-medium">Outstanding Balance</th>
                    <th className="pb-3 text-right font-medium">Statement</th>
                  </tr>
                </thead>
                <tbody>
                  {vendorSummaries.map(({ vendor, statement }) => (
                    <tr key={vendor.id} className="border-b border-slate-50 hover:bg-slate-50/70">
                      <td className="py-3">
                        <p className="font-medium text-slate-900">{vendor.name}</p>
                        <p className="text-xs text-slate-500">
                          {vendor.code} · {vendor.contactPerson}
                        </p>
                      </td>
                      <td className="py-3 text-slate-600">{vendor.paymentTerms}</td>
                      <td className="py-3 text-right font-medium text-slate-900">
                        {formatINR(statement.totalBilled)}
                      </td>
                      <td className="py-3 text-right text-emerald-700">
                        {formatINR(statement.totalPaid)}
                      </td>
                      <td className="py-3 text-right text-slate-600">
                        {formatINR(statement.totalCredited + statement.totalVoided)}
                      </td>
                      <td className="py-3 text-right">
                        <Badge
                          variant={
                            statement.outstandingBalance > 0
                              ? "warning"
                              : statement.outstandingBalance === 0
                              ? "success"
                              : "secondary"
                          }
                          className={cn("font-semibold")}
                        >
                          {formatINR(statement.outstandingBalance)}
                        </Badge>
                      </td>
                      <td className="py-3 text-right">
                        <Link href={`/procurement/vendors/statements/${vendor.id}`}>
                          <Button variant="outline" size="sm" className="gap-1.5">
                            Open Statement <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </RoleAccessGate>
  );
}
