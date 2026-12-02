"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  History,
  PackageCheck,
  PackageSearch,
  Search,
  Truck,
} from "lucide-react";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import {
  formatINR,
  inspectionStatusBadgeClass,
  poStatusBadgeClass,
  ROLE_PERMISSIONS,
} from "@/lib/procurement-utils";
import { groupReceipts, POReceiptProgress, poReceiptProgress, ReceiptSummary } from "@/lib/receipt-utils";
import { cn, formatNumber } from "@/lib/utils";
import { RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PurchaseOrder } from "@/types/procurement";

type POStatusFilter = "all" | "awaiting" | "ready" | "partial" | "complete";
type SortKey = "expected" | "order" | "amount" | "outstanding";
type ReceiptFilter = "all" | "damaged" | "completed";

interface PORow {
  po: PurchaseOrder;
  progress: POReceiptProgress;
  bucket: Exclude<POStatusFilter, "all">;
  vendorName: string;
  department: string;
  latestReceipt?: ReceiptSummary;
}

export default function ReceiveGoodsDashboardPage() {
  const { purchaseOrders, vendors, purchaseRequests, stockIns } = useProcurementStore();
  const { role } = useCatalogueStore();

  const [tab, setTab] = useState<"orders" | "receipts">("orders");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<POStatusFilter>("all");
  const [vendorFilter, setVendorFilter] = useState("all");
  const [sortKey, setSortKey] = useState<SortKey>("expected");
  const [receiptFilter, setReceiptFilter] = useState<ReceiptFilter>("all");

  const canReceive = ROLE_PERMISSIONS.canReceiveGoods(role);
  const today = new Date().toISOString().slice(0, 10);

  const requisitionById = useMemo(
    () => new Map(purchaseRequests.map((r) => [r.id, r])),
    [purchaseRequests]
  );
  const vendorById = useMemo(() => new Map(vendors.map((v) => [v.id, v])), [vendors]);
  const receipts = useMemo(() => groupReceipts(stockIns), [stockIns]);

  const latestReceiptByPo = useMemo(() => {
    const map = new Map<string, ReceiptSummary>();
    for (const receipt of receipts) {
      if (receipt.poId && !map.has(receipt.poId)) map.set(receipt.poId, receipt);
    }
    return map;
  }, [receipts]);

  const rows: PORow[] = useMemo(
    () =>
      purchaseOrders
        .filter((po) => po.status !== "Cancelled")
        .map((po) => {
          const progress = poReceiptProgress(po);
          const requisition = po.requestId ? requisitionById.get(po.requestId) : undefined;
          const bucket: Exclude<POStatusFilter, "all"> =
            progress.remainingQty <= 0
              ? "complete"
              : !progress.started
              ? po.expectedDeliveryDate <= today
                ? "ready"
                : "awaiting"
              : "partial";
          return {
            po,
            progress,
            bucket,
            vendorName: vendorById.get(po.vendorId)?.name ?? "Unknown vendor",
            department: requisition?.department ?? "Direct Purchase",
            latestReceipt: latestReceiptByPo.get(po.id),
          };
        }),
    [purchaseOrders, requisitionById, vendorById, latestReceiptByPo, today]
  );

  const counts = useMemo(
    () => ({
      awaiting: rows.filter((r) => r.bucket === "awaiting").length,
      ready: rows.filter((r) => r.bucket === "ready").length,
      partial: rows.filter((r) => r.bucket === "partial").length,
      complete: rows.filter((r) => r.bucket === "complete").length,
      damagedReceipts: receipts.filter((r) => r.damagedQty > 0).length,
      completedReceipts: receipts.filter((r) => r.inspectionStatus !== "Pending Inspection").length,
    }),
    [rows, receipts]
  );

  const query = search.trim().toLowerCase();

  const filteredRows = useMemo(() => {
    const list = rows.filter((row) => {
      if (statusFilter !== "all" && row.bucket !== statusFilter) return false;
      if (vendorFilter !== "all" && row.po.vendorId !== vendorFilter) return false;
      if (!query) return true;
      return (
        row.po.poNumber.toLowerCase().includes(query) ||
        row.vendorName.toLowerCase().includes(query) ||
        row.department.toLowerCase().includes(query) ||
        (row.po.requestCode?.toLowerCase().includes(query) ?? false) ||
        (row.po.remarks?.toLowerCase().includes(query) ?? false)
      );
    });

    return list.sort((a, b) => {
      switch (sortKey) {
        case "order":
          return b.po.orderDate.localeCompare(a.po.orderDate);
        case "amount":
          return b.po.totalAmount - a.po.totalAmount;
        case "outstanding":
          return b.progress.remainingQty - a.progress.remainingQty;
        default:
          return (
            a.po.expectedDeliveryDate.localeCompare(b.po.expectedDeliveryDate) ||
            a.po.poNumber.localeCompare(b.po.poNumber)
          );
      }
    });
  }, [rows, statusFilter, vendorFilter, query, sortKey]);

  const filteredReceipts = useMemo(
    () =>
      receipts.filter((receipt) => {
        if (receiptFilter === "damaged" && receipt.damagedQty <= 0) return false;
        if (receiptFilter === "completed" && receipt.inspectionStatus === "Pending Inspection") return false;
        if (vendorFilter !== "all" && receipt.vendorId !== vendorFilter) return false;
        if (!query) return true;
        const po = receipt.poId
          ? purchaseOrders.find((p) => p.id === receipt.poId)
          : undefined;
        return (
          receipt.receiptCode.toLowerCase().includes(query) ||
          (vendorById.get(receipt.vendorId)?.name.toLowerCase().includes(query) ?? false) ||
          (po?.poNumber.toLowerCase().includes(query) ?? false)
        );
      }),
    [receipts, receiptFilter, vendorFilter, query, purchaseOrders, vendorById]
  );

  const cards = [
    {
      key: "awaiting",
      label: "Awaiting Delivery",
      value: counts.awaiting,
      note: "Not yet due",
      icon: Truck,
      active: tab === "orders" && statusFilter === "awaiting",
      onClick: () => {
        setTab("orders");
        setStatusFilter("awaiting");
      },
    },
    {
      key: "ready",
      label: "Ready to Receive",
      value: counts.ready,
      note: "Due now or overdue",
      icon: PackageSearch,
      active: tab === "orders" && statusFilter === "ready",
      onClick: () => {
        setTab("orders");
        setStatusFilter("ready");
      },
    },
    {
      key: "partial",
      label: "Partially Received",
      value: counts.partial,
      note: "Balance outstanding",
      icon: PackageCheck,
      active: tab === "orders" && statusFilter === "partial",
      onClick: () => {
        setTab("orders");
        setStatusFilter("partial");
      },
    },
    {
      key: "damaged",
      label: "Damaged / Partly Accepted",
      value: counts.damagedReceipts,
      note: "Damaged qty excluded from stock",
      icon: AlertTriangle,
      active: tab === "receipts" && receiptFilter === "damaged",
      onClick: () => {
        setTab("receipts");
        setReceiptFilter("damaged");
      },
    },
    {
      key: "complete",
      label: "Completed Receipts",
      value: counts.completedReceipts,
      note: "Accepted into stock",
      icon: CheckCircle2,
      active: tab === "receipts" && receiptFilter === "completed",
      onClick: () => {
        setTab("receipts");
        setReceiptFilter("completed");
      },
    },
  ];

  return (
    <RoleAccessGate
      screen="P4"
      title="Receive Goods"
      allowedRolesLabel="Store Keeper, Store Manager, Purchase Manager, Admin"
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-2xl font-semibold text-slate-900">Receive Goods</h2>
            <p className="text-sm text-slate-500">
              Receive, inspect and accept products against a Purchase Order. Accepted quantities
              enter stock as soon as the receipt is submitted.
            </p>
          </div>
          <Badge variant="outline" className="w-fit gap-1.5">
            <PackageCheck className="h-3.5 w-3.5 text-primary" />
            Inspection &amp; stock acceptance happen here
          </Badge>
        </div>

        {/* Summary */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.key}
                type="button"
                onClick={card.onClick}
                className={cn(
                  "rounded-xl border bg-white p-4 text-left transition-colors hover:border-primary/40",
                  card.active ? "border-primary ring-2 ring-primary/15" : "border-slate-200"
                )}
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-500">{card.label}</p>
                  <Icon className="h-4 w-4 text-slate-400" />
                </div>
                <p className="mt-2 text-2xl font-semibold text-slate-900">{card.value}</p>
                <p className="text-[11px] text-slate-400">{card.note}</p>
              </button>
            );
          })}
        </div>

        <Tabs
          value={tab}
          onValueChange={(value) => {
            setTab(value as typeof tab);
            if (value === "orders") setReceiptFilter("all");
            else setStatusFilter("all");
          }}
        >
          <TabsList>
            <TabsTrigger value="orders">
              Purchase Orders ({rows.filter((r) => r.progress.remainingQty > 0).length} open)
            </TabsTrigger>
            <TabsTrigger value="receipts" className="gap-1.5">
              <History className="h-3.5 w-3.5" /> Receipt History ({receipts.length})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder={
                    tab === "orders"
                      ? "Search PO number, vendor, department or requisition..."
                      : "Search receipt number, PO or vendor..."
                  }
                  className="pl-9"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Select value={vendorFilter} onValueChange={setVendorFilter}>
                  <SelectTrigger className="w-[190px]">
                    <SelectValue placeholder="All vendors" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All vendors</SelectItem>
                    {vendors.map((vendor) => (
                      <SelectItem key={vendor.id} value={vendor.id}>
                        {vendor.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {tab === "orders" ? (
                  <Select value={sortKey} onValueChange={(v) => setSortKey(v as SortKey)}>
                    <SelectTrigger className="w-[210px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="expected">Expected delivery (soonest)</SelectItem>
                      <SelectItem value="order">Order date (newest)</SelectItem>
                      <SelectItem value="amount">Order value (highest)</SelectItem>
                      <SelectItem value="outstanding">Balance to receive</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <Select
                    value={receiptFilter}
                    onValueChange={(v) => setReceiptFilter(v as ReceiptFilter)}
                  >
                    <SelectTrigger className="w-[190px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All receipts</SelectItem>
                      <SelectItem value="damaged">With damaged items</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                    </SelectContent>
                  </Select>
                )}

                {(statusFilter !== "all" || receiptFilter !== "all" || vendorFilter !== "all") && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setStatusFilter("all");
                      setReceiptFilter("all");
                      setVendorFilter("all");
                    }}
                  >
                    Clear filters
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {tab === "orders" ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Purchase Orders ({filteredRows.length})
              </CardTitle>
              <CardDescription>
                Awaiting = not yet due · Ready = due now or overdue · Partially received = balance
                outstanding.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1050px] text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                      <th className="pb-3 pr-3 font-medium">PO Number</th>
                      <th className="pb-3 pr-3 font-medium">Vendor</th>
                      <th className="pb-3 pr-3 font-medium">Department</th>
                      <th className="pb-3 pr-3 font-medium">Order Date</th>
                      <th className="pb-3 pr-3 font-medium">Expected Delivery</th>
                      <th className="pb-3 pr-3 font-medium">Products</th>
                      <th className="pb-3 pr-3 font-medium">Qty (Ord / Rec)</th>
                      <th className="pb-3 pr-3 font-medium">Status</th>
                      <th className="pb-3 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-12 text-center text-slate-400">
                          No purchase orders match this view.
                        </td>
                      </tr>
                    ) : (
                      filteredRows.map((row) => (
                        <tr
                          key={row.po.id}
                          className="border-b border-slate-50 align-top hover:bg-slate-50/60"
                        >
                          <td className="py-3 pr-3">
                            <Link
                              href={`/procurement/orders/${row.po.id}`}
                              className="font-mono text-xs font-semibold text-primary hover:underline"
                            >
                              {row.po.poNumber}
                            </Link>
                            <p className="mt-1 text-[11px] text-slate-400">
                              {row.po.requestCode ?? "Direct PO"}
                            </p>
                          </td>
                          <td className="py-3 pr-3 text-slate-700">{row.vendorName}</td>
                          <td className="py-3 pr-3 text-slate-700">{row.department}</td>
                          <td className="py-3 pr-3 text-slate-600">{row.po.orderDate}</td>
                          <td className="py-3 pr-3 text-slate-600">
                            {row.po.expectedDeliveryDate}
                          </td>
                          <td className="py-3 pr-3 text-slate-700">{row.progress.products}</td>
                          <td className="py-3 pr-3">
                            <p className="font-medium text-slate-900">
                              {formatNumber(row.progress.orderedQty)} /{" "}
                              <span
                                className={cn(
                                  row.progress.receivedQty > 0
                                    ? "text-emerald-700"
                                    : "text-slate-500"
                                )}
                              >
                                {formatNumber(row.progress.receivedQty)}
                              </span>
                            </p>
                            {row.progress.remainingQty > 0 && (
                              <p className="text-[11px] text-amber-700">
                                {formatNumber(row.progress.remainingQty)} packs to receive
                              </p>
                            )}
                          </td>
                          <td className="py-3 pr-3">
                            <Badge className={poStatusBadgeClass(row.po.status)}>
                              {row.po.status}
                            </Badge>
                          </td>
                          <td className="py-3 text-right">
                            {row.progress.remainingQty > 0 ? (
                              canReceive ? (
                                <Link href={`/procurement/receive/${row.po.id}`}>
                                  <Button size="sm" className="gap-1.5">
                                    <PackageCheck className="h-3.5 w-3.5" />
                                    {row.progress.started ? "Continue" : "Receive Goods"}
                                  </Button>
                                </Link>
                              ) : (
                                <Button size="sm" variant="outline" disabled>
                                  Receive Goods
                                </Button>
                              )
                            ) : row.latestReceipt ? (
                              <Link
                                href={`/procurement/receive/receipts/${encodeURIComponent(
                                  row.latestReceipt.receiptCode
                                )}`}
                              >
                                <Button size="sm" variant="outline" className="gap-1.5">
                                  <History className="h-3.5 w-3.5" /> View Receipt
                                </Button>
                              </Link>
                            ) : (
                              <Badge variant="outline" className="gap-1">
                                <CheckCircle2 className="h-3 w-3" /> Fully received
                              </Badge>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Receipt History ({filteredReceipts.length})</CardTitle>
              <CardDescription>
                Every goods receipt with its inspection outcome and accepted quantities. Open a
                receipt to see the full delivery record.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1180px] text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                      <th className="pb-3 pr-3 font-medium">Receipt No.</th>
                      <th className="pb-3 pr-3 font-medium">PO Number</th>
                      <th className="pb-3 pr-3 font-medium">Vendor</th>
                      <th className="pb-3 pr-3 font-medium">Receipt Date</th>
                      <th className="pb-3 pr-3 font-medium">Received By</th>
                      <th className="pb-3 pr-3 font-medium">Products</th>
                      <th className="pb-3 pr-3 font-medium">Received</th>
                      <th className="pb-3 pr-3 font-medium">Damaged</th>
                      <th className="pb-3 pr-3 font-medium">Accepted</th>
                      <th className="pb-3 pr-3 font-medium">Inspection</th>
                      <th className="pb-3 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredReceipts.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-12 text-center text-slate-400">
                          No goods receipts recorded yet.
                        </td>
                      </tr>
                    ) : (
                      filteredReceipts.map((receipt) => {
                        const po = receipt.poId
                          ? purchaseOrders.find((p) => p.id === receipt.poId)
                          : undefined;
                        return (
                          <tr
                            key={receipt.receiptCode}
                            className="border-b border-slate-50 hover:bg-slate-50/60"
                          >
                            <td className="py-3 pr-3 font-mono text-xs font-semibold text-slate-900">
                              {receipt.receiptCode}
                            </td>
                            <td className="py-3 pr-3 text-slate-700">{po?.poNumber ?? "—"}</td>
                            <td className="py-3 pr-3 text-slate-700">
                              {vendorById.get(receipt.vendorId)?.name ?? "—"}
                            </td>
                            <td className="py-3 pr-3 text-slate-600">{receipt.receivedDate}</td>
                            <td className="py-3 pr-3 text-slate-600">{receipt.receivedBy}</td>
                            <td className="py-3 pr-3 text-slate-700">{receipt.productCount}</td>
                            <td className="py-3 pr-3 text-slate-700">
                              {formatNumber(receipt.receivedQty)} packs
                            </td>
                            <td className="py-3 pr-3">
                              <span
                                className={
                                  receipt.damagedQty > 0
                                    ? "font-medium text-amber-700"
                                    : "text-slate-500"
                                }
                              >
                                {formatNumber(receipt.damagedQty)} packs
                              </span>
                            </td>
                            <td className="py-3 pr-3 font-medium text-emerald-700">
                              {formatNumber(receipt.acceptedQty)} packs
                            </td>
                            <td className="py-3 pr-3">
                              <Badge className={inspectionStatusBadgeClass(receipt.inspectionStatus)}>
                                {receipt.inspectionStatus}
                              </Badge>
                            </td>
                            <td className="py-3 text-right">
                              <Link
                                href={`/procurement/receive/receipts/${encodeURIComponent(
                                  receipt.receiptCode
                                )}`}
                              >
                                <Button size="sm" variant="outline">
                                  View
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
        )}

        <p className="text-xs text-slate-400">
          Accepted quantities are released to stock when the Store Keeper submits the receipt — no
          separate verification step. Receipts stay linked to their Purchase Order, requisition and
          vendor bill history.
        </p>
      </div>
    </RoleAccessGate>
  );
}
