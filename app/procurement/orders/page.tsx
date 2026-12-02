"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpDown,
  CheckCircle2,
  Clock,
  Eye,
  Plus,
  Search,
  ShoppingCart,
  Truck,
} from "lucide-react";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { formatINR, poStatusBadgeClass, ROLE_PERMISSIONS } from "@/lib/procurement-utils";
import { formatNumber } from "@/lib/utils";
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

const PO_STATUSES = [
  "Draft",
  "Pending Approval",
  "Ordered",
  "Placed",
  "Acknowledged",
  "Partially Delivered",
  "Delivered",
  "Cancelled",
];

export default function PurchaseOrdersPage() {
  const { purchaseOrders, vendors } = useProcurementStore();
  const { itemsById, role } = useCatalogueStore();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [vendorFilter, setVendorFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [sortBy, setSortBy] = useState("date_desc");

  const canCreate = ROLE_PERMISSIONS.canPlacePurchaseOrder(role);

  const stats = useMemo(() => {
    const open = purchaseOrders.filter(
      (po) =>
        po.status === "Ordered" ||
        po.status === "Placed" ||
        po.status === "Acknowledged" ||
        po.status === "Partially Delivered" ||
        po.status === "Pending Approval"
    ).length;
    const delivered = purchaseOrders.filter((po) => po.status === "Delivered").length;
    const totalValue = purchaseOrders
      .filter((po) => po.status !== "Cancelled")
      .reduce((sum, po) => sum + po.totalAmount, 0);
    return { total: purchaseOrders.length, open, delivered, totalValue };
  }, [purchaseOrders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return purchaseOrders
      .filter((po) => {
        if (statusFilter !== "all" && po.status !== statusFilter) return false;
        if (vendorFilter !== "all" && po.vendorId !== vendorFilter) return false;
        if (dateFilter && po.orderDate !== dateFilter) return false;
        if (!q) return true;
        const vendor = vendors.find((v) => v.id === po.vendorId);
        const productNames = po.items
          .map((li) => itemsById[li.itemId]?.name ?? "")
          .join(" ")
          .toLowerCase();
        const productSkus = po.items
          .map((li) => itemsById[li.itemId]?.sku ?? "")
          .join(" ")
          .toLowerCase();
        return (
          po.poNumber.toLowerCase().includes(q) ||
          (po.requestCode?.toLowerCase().includes(q) ?? false) ||
          (vendor?.name.toLowerCase().includes(q) ?? false) ||
          (vendor?.code.toLowerCase().includes(q) ?? false) ||
          productNames.includes(q) ||
          productSkus.includes(q)
        );
      })
      .sort((a, b) => {
        switch (sortBy) {
          case "date_asc":
            return a.orderDate.localeCompare(b.orderDate) || a.poNumber.localeCompare(b.poNumber);
          case "amount_desc":
            return b.totalAmount - a.totalAmount;
          case "amount_asc":
            return a.totalAmount - b.totalAmount;
          default:
            return b.orderDate.localeCompare(a.orderDate) || b.poNumber.localeCompare(a.poNumber);
        }
      });
  }, [purchaseOrders, statusFilter, vendorFilter, dateFilter, search, vendors, itemsById, sortBy]);

  return (
    <RoleAccessGate
      screen="PO_LIST"
      title="Purchase Orders"
      allowedRolesLabel="Purchase Manager, Store Manager, Store Keeper, Accounts, Owner, Admin"
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-2xl font-semibold text-slate-900">
              Purchase Orders
            </h2>
            <p className="text-sm text-slate-500">
              Vendor-wise purchase orders generated from approved requisitions and direct orders.
            </p>
          </div>
          {canCreate ? (
            <Link href="/procurement/orders/new">
              <Button className="gap-2">
                <Plus className="h-4 w-4" /> Create Direct PO
              </Button>
            </Link>
          ) : (
            <Button
              disabled
              className="gap-2"
              title="Only Purchase Manager or Admin can create purchase orders"
            >
              <Plus className="h-4 w-4" /> Create Direct PO
            </Button>
          )}
        </div>

        {/* Summary KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Total Orders", value: stats.total, icon: ShoppingCart, color: "text-blue-600 bg-blue-50" },
            { label: "Open Orders", value: stats.open, icon: Clock, color: "text-amber-600 bg-amber-50" },
            { label: "Delivered", value: stats.delivered, icon: CheckCircle2, color: "text-emerald-600 bg-emerald-50" },
            { label: "Active Order Value", value: formatINR(stats.totalValue), icon: Truck, color: "text-violet-600 bg-violet-50" },
          ].map((k) => (
            <Card key={k.label}>
              <CardContent className="flex items-center gap-4 p-4">
                <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${k.color}`}>
                  <k.icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">{k.label}</p>
                  <p className="text-xl font-semibold text-slate-900">{k.value}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="p-4">
            <div className="grid gap-3 md:grid-cols-5">
              <div className="relative md:col-span-2">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="Search PO number, vendor, REQ_ code, product..."
                  className="pl-9"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="All Statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  {PO_STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {status}
                    </SelectItem>
                  ))}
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
              <div className="flex gap-2">
                <Input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="flex-1"
                  aria-label="Filter by order date"
                />
                {dateFilter && (
                  <Button variant="ghost" size="sm" onClick={() => setDateFilter("")}>
                    Clear
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Truck className="h-4 w-4 text-primary" /> All Purchase Orders ({filtered.length})
            </CardTitle>
            <div className="flex items-center gap-2">
              <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger className="h-8 w-[190px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="date_desc">Order Date · Newest</SelectItem>
                  <SelectItem value="date_asc">Order Date · Oldest</SelectItem>
                  <SelectItem value="amount_desc">Amount · High to Low</SelectItem>
                  <SelectItem value="amount_asc">Amount · Low to High</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                    <th className="pb-3 font-medium">PO Number</th>
                    <th className="pb-3 font-medium">Vendor</th>
                    <th className="pb-3 font-medium">Requisition</th>
                    <th className="pb-3 font-medium">Products</th>
                    <th className="pb-3 font-medium">Total Amount</th>
                    <th className="pb-3 font-medium">Order Date</th>
                    <th className="pb-3 font-medium">Expected Delivery</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-slate-400">
                        No purchase orders match your filters.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((po) => {
                      const vendor = vendors.find((v) => v.id === po.vendorId);
                      const totalPacks = po.items.reduce((sum, li) => sum + li.orderedQty, 0);
                      return (
                        <tr
                          key={po.id}
                          className="border-b border-slate-50 transition-colors hover:bg-slate-50/70"
                        >
                          <td className="py-3 font-mono text-xs font-semibold text-primary">
                            <Link href={`/procurement/orders/${po.id}`} className="hover:underline">
                              {po.poNumber}
                            </Link>
                            <p className="mt-0.5 font-sans text-[11px] font-normal text-slate-400">
                              {po.sourceType === "direct" ? "Direct PO" : "From Requisition"}
                            </p>
                          </td>
                          <td className="py-3">
                            <p className="font-medium text-slate-900">{vendor?.name ?? po.vendorId}</p>
                            {vendor && (
                              <p className="text-xs text-slate-500">
                                {vendor.code} · {vendor.paymentTerms}
                              </p>
                            )}
                          </td>
                          <td className="py-3">
                            {po.requestId && po.requestCode ? (
                              <Link
                                href={`/procurement/requests/${po.requestId}`}
                                className="font-mono text-xs text-primary hover:underline"
                              >
                                {po.requestCode}
                              </Link>
                            ) : (
                              <span className="text-xs text-slate-400">Direct PO</span>
                            )}
                          </td>
                          <td className="py-3">
                            <p className="font-medium text-slate-900">
                              {po.items.length} product{po.items.length !== 1 ? "s" : ""}
                            </p>
                            <p className="text-xs text-slate-500">
                              {formatNumber(totalPacks)} packs
                            </p>
                          </td>
                          <td className="py-3 font-semibold text-slate-900">
                            {formatINR(po.totalAmount)}
                          </td>
                          <td className="py-3 text-slate-600">{po.orderDate}</td>
                          <td className="py-3 text-slate-600">{po.expectedDeliveryDate}</td>
                          <td className="py-3">
                            <Badge className={poStatusBadgeClass(po.status)}>{po.status}</Badge>
                          </td>
                          <td className="py-3 text-right">
                            <Link href={`/procurement/orders/${po.id}`}>
                              <Button variant="outline" size="sm" className="gap-1.5">
                                <Eye className="h-3.5 w-3.5" /> Open
                              </Button>
                            </Link>
                          </td>
                        </tr>
                      );
                    })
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
