"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Search,
  ClipboardList,
  Clock,
  CheckCircle2,
  PackageCheck,
  ArrowUpDown,
  Eye,
} from "lucide-react";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import {
  formatINR,
  requestStatusBadgeClass,
  ROLE_PERMISSIONS,
} from "@/lib/procurement-utils";
import { formatNumber } from "@/lib/utils";
import { RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import { ReplenishmentInbox } from "@/components/procurement/ReplenishmentInbox";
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

export default function PurchaseRequestsPage() {
  const { purchaseRequests, vendors } = useProcurementStore();
  const { itemsById, role } = useCatalogueStore();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [vendorFilter, setVendorFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");

  const canCreate = ROLE_PERMISSIONS.canCreatePR(role);

  const stats = useMemo(() => {
    const placed = purchaseRequests.filter((r) => r.status === "Placed").length;
    const quoted = purchaseRequests.filter((r) => r.status === "Quoted").length;
    const delivered = purchaseRequests.filter((r) => r.status === "Delivered").length;
    return { total: purchaseRequests.length, placed, quoted, delivered };
  }, [purchaseRequests]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return purchaseRequests
      .filter((pr) => {
        if (statusFilter !== "all" && pr.status !== statusFilter) return false;
        if (vendorFilter !== "all" && pr.vendorId !== vendorFilter) return false;
        if (dateFilter && pr.requestedDate !== dateFilter) return false;
        if (q) {
          const item = itemsById[pr.itemId];
          const vendor = vendors.find((v) => v.id === pr.vendorId);
          const match =
            pr.code.toLowerCase().includes(q) ||
            (item?.name.toLowerCase().includes(q) ?? false) ||
            (item?.sku.toLowerCase().includes(q) ?? false) ||
            (vendor?.name.toLowerCase().includes(q) ?? false);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) =>
        sortDir === "desc"
          ? b.requestedDate.localeCompare(a.requestedDate) || b.code.localeCompare(a.code)
          : a.requestedDate.localeCompare(b.requestedDate) || a.code.localeCompare(b.code)
      );
  }, [purchaseRequests, statusFilter, vendorFilter, dateFilter, search, itemsById, vendors, sortDir]);

  return (
    <RoleAccessGate
      screen="P1"
      title="Purchase Requests"
      allowedRolesLabel="Store Keeper, Purchase Manager, Admin, Owner"
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-2xl font-semibold text-slate-900">
              Purchase Requests
            </h2>
            <p className="text-sm text-slate-500">
              Track procurement requests and incoming low-stock replenishment
              requests from store teams.
            </p>
          </div>
          {canCreate ? (
            <Link href="/procurement/requests/new">
              <Button className="gap-2">
                <Plus className="h-4 w-4" /> New Purchase Request
              </Button>
            </Link>
          ) : (
            <Button disabled className="gap-2" title="Only Store Keeper, Purchase Manager, or Admin can create requests">
              <Plus className="h-4 w-4" /> New Purchase Request
            </Button>
          )}
        </div>

        {/* Summary KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Total Requests", value: stats.total, icon: ClipboardList, color: "text-blue-600 bg-blue-50" },
            { label: "Placed (Needs Quote)", value: stats.placed, icon: Clock, color: "text-amber-600 bg-amber-50" },
            { label: "Quoted (Awaiting Goods)", value: stats.quoted, icon: PackageCheck, color: "text-violet-600 bg-violet-50" },
            { label: "Delivered", value: stats.delivered, icon: CheckCircle2, color: "text-emerald-600 bg-emerald-50" },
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

        {/* Replenishment Requests from S7 — Purchase Manager only */}
        <ReplenishmentInbox />

        {/* Filters */}
        <Card>
          <CardContent className="p-4">
            <div className="grid gap-3 md:grid-cols-5">
              <div className="relative md:col-span-2">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="Search REQ_ code, product, SKU, vendor..."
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
                  <SelectItem value="Placed">Placed</SelectItem>
                  <SelectItem value="Quoted">Quoted</SelectItem>
                  <SelectItem value="Delivered">Delivered</SelectItem>
                  <SelectItem value="Cancelled">Cancelled</SelectItem>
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
            <CardTitle className="text-base">
              All Requests ({filtered.length})
            </CardTitle>
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 text-xs"
              onClick={() => setSortDir((d) => (d === "desc" ? "asc" : "desc"))}
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              Date ({sortDir === "desc" ? "Newest" : "Oldest"})
            </Button>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                    <th className="pb-3 font-medium">Request Code</th>
                    <th className="pb-3 font-medium">Product (Catalogue)</th>
                    <th className="pb-3 font-medium">Qty (Packs)</th>
                    <th className="pb-3 font-medium">Vendor</th>
                    <th className="pb-3 font-medium">Quoted Price</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 font-medium">Date</th>
                    <th className="pb-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        No purchase requests match your filters.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((pr) => {
                      const item = itemsById[pr.itemId];
                      const pack = item?.packs.find((p) => p.id === pr.packId);
                      const vendor = vendors.find((v) => v.id === pr.vendorId);
                      return (
                        <tr
                          key={pr.id}
                          className="border-b border-slate-50 transition-colors hover:bg-slate-50/70"
                        >
                          <td className="py-3 font-mono text-xs font-semibold text-primary">
                            <Link href={`/procurement/requests/${pr.id}`} className="hover:underline">
                              {pr.code}
                            </Link>
                          </td>
                          <td className="py-3">
                            <p className="font-medium text-slate-900">
                              {item?.name ?? pr.itemId}
                            </p>
                            <p className="text-xs text-slate-500">
                              {pack ? `${pack.brand} · ${pack.packSize}` : "Standard Pack"} · {item?.sku}
                            </p>
                          </td>
                          <td className="py-3">
                            <p className="font-medium text-slate-900">
                              {formatNumber(pr.requestedQty)} packs
                            </p>
                            {pack && item && (
                              <p className="text-xs text-slate-500">
                                {formatNumber(pr.requestedQty * pack.factor)} {item.baseUnit}
                              </p>
                            )}
                          </td>
                          <td className="py-3 text-slate-700">{vendor?.name ?? pr.vendorId}</td>
                          <td className="py-3 text-slate-700">
                            {pr.quotedUnitPrice ? (
                              <span>{formatINR(pr.quotedUnitPrice)} / pack</span>
                            ) : (
                              <span className="text-xs text-slate-400">Awaiting quote</span>
                            )}
                          </td>
                          <td className="py-3">
                            <Badge className={requestStatusBadgeClass(pr.status)}>
                              {pr.status}
                            </Badge>
                          </td>
                          <td className="py-3 text-slate-600">{pr.requestedDate}</td>
                          <td className="py-3 text-right">
                            <Link href={`/procurement/requests/${pr.id}`}>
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
