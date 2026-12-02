"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Eye,
  PackageSearch,
  Search,
  ShoppingCart,
  X,
} from "lucide-react";
import type { ReplenishmentRequest, ReplenishmentStatus } from "@/types";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useReorderStore } from "@/store/useReorderStore";
import { canPerform } from "@/lib/permissions";
import {
  formatQty,
  reorderPriorityBadgeClass,
  replenishmentStatusBadgeClass,
  requestItemCount,
  requestTotalQty,
} from "@/lib/reorder-utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const STATUS_FILTERS: Array<ReplenishmentStatus | "All"> = [
  "All",
  "Pending Review",
  "Under Review",
  "Vendor Selection",
  "Partially Ordered",
  "Fully Ordered",
  "Rejected",
];

const STATUS_RANK: Record<ReplenishmentStatus, number> = {
  "Pending Review": 0,
  "Under Review": 1,
  "Vendor Selection": 2,
  "Partially Ordered": 3,
  "Fully Ordered": 4,
  Rejected: 5,
};

/**
 * Purchase Manager inbox for S7 reorder requests. Rendered inside the existing
 * Purchase Requests screen; each request opens the full review → vendor → PO
 * workflow without changing stock (only P4 goods receipt does that).
 */
export function ReplenishmentInbox() {
  const router = useRouter();
  const role = useCatalogueStore((s) => s.role);
  const requests = useReorderStore((s) => s.requests);
  const markUnderReview = useReorderStore((s) => s.markUnderReview);

  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [priorityFilter, setPriorityFilter] = useState<string>("All");
  const [storeFilter, setStoreFilter] = useState<string>("All");
  const [dateFilter, setDateFilter] = useState("");
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const canReview = canPerform(role, "reorder.review");
  if (!canReview) return null;

  const stores = useMemo(
    () => Array.from(new Set(requests.map((r) => r.store))).sort(),
    [requests]
  );

  const pendingCount = requests.filter(
    (r) => r.status === "Pending Review"
  ).length;
  const reviewCount = requests.filter(
    (r) => r.status === "Under Review" || r.status === "Vendor Selection"
  ).length;
  const orderedCount = requests.filter(
    (r) => r.status === "Fully Ordered" || r.status === "Partially Ordered"
  ).length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests
      .filter((r) => {
        if (statusFilter !== "All" && r.status !== statusFilter) return false;
        if (priorityFilter !== "All" && r.priority !== priorityFilter) return false;
        if (storeFilter !== "All" && r.store !== storeFilter) return false;
        if (dateFilter && r.requestedDate !== dateFilter) return false;
        if (!q) return true;
        return (
          r.code.toLowerCase().includes(q) ||
          r.requestedBy.toLowerCase().includes(q) ||
          r.store.toLowerCase().includes(q) ||
          r.purchaseOrderCodes?.some((code) => code.toLowerCase().includes(q))
        );
      })
      .sort(
        (a, b) =>
          STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
          b.requestedAt.localeCompare(a.requestedAt)
      );
  }, [requests, statusFilter, priorityFilter, storeFilter, dateFilter, search]);

  const openRequest = (request: ReplenishmentRequest) => {
    if (request.status === "Pending Review") {
      const result = markUnderReview(request.id, role);
      if (!result.ok) {
        setFeedback(result.error ?? "Could not start the review.");
        return;
      }
    }
    router.push(`/procurement/reorder/${request.id}`);
  };

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex flex-wrap items-center gap-2 text-base">
            <PackageSearch className="h-4 w-4 text-primary" />
            Reorder Requests (S7)
            <Badge variant="warning">{pendingCount} new</Badge>
            {reviewCount > 0 && (
              <Badge variant="secondary">{reviewCount} in review</Badge>
            )}
            {orderedCount > 0 && (
              <Badge variant="success">{orderedCount} ordered</Badge>
            )}
          </CardTitle>
          <p className="mt-1 text-xs text-slate-500">
            Requests raised by Store Managers and Store Keepers. Review items,
            assign vendors and generate purchase orders. Stock changes only when
            goods are received (P4).
          </p>
        </div>
        <Link href="/procurement/orders">
          <Button variant="outline" size="sm" className="gap-1.5">
            <ShoppingCart className="h-3.5 w-3.5" /> Purchase Orders
          </Button>
        </Link>
      </CardHeader>
      <CardContent className="space-y-4">
        {feedback && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="flex-1">{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="rounded p-0.5 opacity-70 hover:opacity-100"
              aria-label="Dismiss message"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Filters */}
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <div className="relative xl:col-span-2">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search request, requester, PO..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger aria-label="Filter by status">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              {STATUS_FILTERS.map((status) => (
                <SelectItem key={status} value={status}>
                  {status === "All" ? "All Statuses" : status}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={priorityFilter} onValueChange={setPriorityFilter}>
            <SelectTrigger aria-label="Filter by priority">
              <SelectValue placeholder="All Priorities" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All Priorities</SelectItem>
              <SelectItem value="Normal">Normal</SelectItem>
              <SelectItem value="Urgent">Urgent</SelectItem>
            </SelectContent>
          </Select>
          <Select value={storeFilter} onValueChange={setStoreFilter}>
            <SelectTrigger aria-label="Filter by store">
              <SelectValue placeholder="All Stores" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All Stores</SelectItem>
              {stores.map((store) => (
                <SelectItem key={store} value={store}>
                  {store}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex gap-2 xl:col-span-2">
            <Input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter by request date"
              className="flex-1"
            />
            {(dateFilter || statusFilter !== "All" || priorityFilter !== "All" || storeFilter !== "All" || search) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDateFilter("");
                  setStatusFilter("All");
                  setPriorityFilter("All");
                  setStoreFilter("All");
                  setSearch("");
                }}
              >
                Clear
              </Button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Request ID</th>
                <th className="pb-3 font-medium">Request Date</th>
                <th className="pb-3 font-medium">Requested By</th>
                <th className="pb-3 font-medium">Store / Outlet</th>
                <th className="pb-3 text-right font-medium">Items</th>
                <th className="pb-3 text-right font-medium">Total Qty</th>
                <th className="pb-3 font-medium">Priority</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((request) => {
                const totalQty = requestTotalQty(request);
                return (
                  <tr
                    key={request.id}
                    className="border-b border-slate-50 transition-colors hover:bg-slate-50/70"
                  >
                    <td className="py-3 pr-3">
                      <Link
                        href={`/procurement/reorder/${request.id}`}
                        className="font-mono text-xs font-semibold text-primary hover:underline"
                      >
                        {request.code}
                      </Link>
                      {request.purchaseOrderCodes?.length ? (
                        <p className="mt-0.5 text-[10px] text-violet-700">
                          {request.purchaseOrderCodes.join(", ")}
                        </p>
                      ) : null}
                    </td>
                    <td className="py-3 pr-3 text-slate-600">
                      {request.requestedDate}
                    </td>
                    <td className="py-3 pr-3 text-slate-700">
                      <p>{request.requestedBy}</p>
                    </td>
                    <td className="py-3 pr-3 text-slate-700">{request.store}</td>
                    <td className="py-3 text-right">
                      <p className="font-medium text-slate-900">
                        {requestItemCount(request)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {request.items.filter((i) => i.status === "Approved").length} approved
                      </p>
                    </td>
                    <td className="py-3 text-right text-slate-700">
                      {formatQty(totalQty)}
                    </td>
                    <td className="py-3 pr-3">
                      <Badge className={reorderPriorityBadgeClass(request.priority)}>
                        {request.priority}
                      </Badge>
                    </td>
                    <td className="py-3 pr-3">
                      <Badge className={replenishmentStatusBadgeClass(request.status)}>
                        {request.status}
                      </Badge>
                      {request.rejectionReason && (
                        <p className="mt-1 max-w-[200px] text-[10px] text-red-600">
                          {request.rejectionReason}
                        </p>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      <Button
                        size="sm"
                        variant={request.status === "Pending Review" ? "default" : "outline"}
                        className="gap-1.5"
                        onClick={() => openRequest(request)}
                      >
                        {request.status === "Pending Review" ? (
                          <>
                            <Eye className="h-3.5 w-3.5" /> Review
                          </>
                        ) : request.status === "Under Review" ||
                          request.status === "Vendor Selection" ? (
                          <>
                            Review &amp; Order <ArrowRight className="h-3.5 w-3.5" />
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" /> View
                          </>
                        )}
                      </Button>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    No reorder requests match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
