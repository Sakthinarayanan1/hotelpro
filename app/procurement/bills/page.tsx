"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, Receipt, Eye } from "lucide-react";
import { useProcurementStore } from "@/store/useProcurementStore";
import {
  billStatusBadgeClass,
  computeBillFinancials,
  computeBillVariance,
  formatINR,
  paymentStatusBadgeClass,
} from "@/lib/procurement-utils";
import { cn } from "@/lib/utils";
import { RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function BillRegisterPage() {
  const { bills, payments, creditNotes, vendors, purchaseOrders, purchaseRequests } =
    useProcurementStore();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [vendorFilter, setVendorFilter] = useState("all");

  const filteredBills = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bills
      .filter((b) => {
        if (statusFilter !== "all" && b.status !== statusFilter) return false;
        if (vendorFilter !== "all" && b.vendorId !== vendorFilter) return false;
        if (q) {
          const vendor = vendors.find((v) => v.id === b.vendorId);
          const po = b.poId ? purchaseOrders.find((p) => p.id === b.poId) : undefined;
          const pr = b.requestId
            ? purchaseRequests.find((r) => r.id === b.requestId)
            : undefined;
          const match =
            b.billNumber.toLowerCase().includes(q) ||
            (vendor?.name.toLowerCase().includes(q) ?? false) ||
            (po?.poNumber.toLowerCase().includes(q) ?? false) ||
            (pr?.code.toLowerCase().includes(q) ?? false);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => b.billDate.localeCompare(a.billDate) || b.createdAt.localeCompare(a.createdAt));
  }, [bills, statusFilter, vendorFilter, search, vendors, purchaseOrders, purchaseRequests]);

  return (
    <RoleAccessGate
      screen="P6"
      title="Bill Register / Bill Inbox"
      allowedRolesLabel="Accounts, Purchase Manager, Owner, Admin"
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-2xl font-semibold text-slate-900">
              Vendor Bill Register
            </h2>
            <p className="text-sm text-slate-500">
              Read-only ledger of vendor invoices. Bills are entered and approved against their
              Purchase Order, using the accepted goods value.
            </p>
          </div>
          <Link href="/procurement/duplicate-bills">
            <Button variant="outline">Duplicate Bill Review (P13)</Button>
          </Link>
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="grid gap-3 md:grid-cols-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="Search bill number, vendor, PO number..."
                  className="pl-9"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="All Bill Statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Bill Statuses</SelectItem>
                  <SelectItem value="Pending">Pending Review</SelectItem>
                  <SelectItem value="Approved">Approved</SelectItem>
                  <SelectItem value="Cancelled">Cancelled</SelectItem>
                  <SelectItem value="Voided">Voided</SelectItem>
                </SelectContent>
              </Select>
              <Select value={vendorFilter} onValueChange={setVendorFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="All Vendors" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Vendors</SelectItem>
                  {vendors.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Receipt className="h-4 w-4 text-primary" /> Vendor Bills ({filteredBills.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                    <th className="pb-3 pr-3 font-medium">Bill No.</th>
                    <th className="pb-3 pr-3 font-medium">PO Number</th>
                    <th className="pb-3 pr-3 font-medium">Vendor</th>
                    <th className="pb-3 pr-3 font-medium">Invoice Date</th>
                    <th className="pb-3 pr-3 font-medium">Billed Amount</th>
                    <th className="pb-3 pr-3 font-medium">Variance vs Accepted</th>
                    <th className="pb-3 pr-3 font-medium">Approval</th>
                    <th className="pb-3 pr-3 font-medium">Payment Status</th>
                    <th className="pb-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBills.map((bill) => {
                    const vendor = vendors.find((v) => v.id === bill.vendorId);
                    const po = bill.poId
                      ? purchaseOrders.find((p) => p.id === bill.poId)
                      : undefined;
                    const variance = computeBillVariance(bill);
                    const fin = computeBillFinancials(bill, payments, creditNotes);

                    return (
                      <tr key={bill.id} className="border-b border-slate-50 hover:bg-slate-50/70">
                        <td className="py-3 pr-3 font-mono text-xs font-semibold text-primary">
                          <Link href={`/procurement/bills/${bill.id}`} className="hover:underline">
                            {bill.billNumber}
                          </Link>
                        </td>
                        <td className="py-3 pr-3 font-mono text-xs text-slate-700">
                          {po?.poNumber ?? "Direct Invoice"}
                        </td>
                        <td className="py-3 pr-3 font-medium text-slate-900">{vendor?.name}</td>
                        <td className="py-3 pr-3 text-slate-600">{bill.billDate}</td>
                        <td className="py-3 pr-3 font-semibold text-slate-900">
                          {formatINR(bill.billedAmount)}
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={cn(
                              "text-xs font-medium",
                              variance.withinTolerance ? "text-emerald-700" : "text-amber-700"
                            )}
                          >
                            {variance.variancePct >= 0 ? "+" : ""}
                            {variance.variancePct}%
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          <Badge className={billStatusBadgeClass(bill.status)}>
                            {bill.status}
                          </Badge>
                        </td>
                        <td className="py-3 pr-3">
                          {bill.status === "Approved" ? (
                            <Badge className={paymentStatusBadgeClass(fin.paymentStatus)}>
                              {fin.paymentStatus}
                            </Badge>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <Link href={`/procurement/bills/${bill.id}`}>
                            <Button variant="outline" size="sm" className="gap-1.5">
                              <Eye className="h-3.5 w-3.5" /> Detail
                            </Button>
                          </Link>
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
