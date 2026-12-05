"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  FileCheck2,
  PackageCheck,
  PackageSearch,
  Plus,
  Search,
  X,
  Zap,
} from "lucide-react";
import type {
  StockRequest,
  StockRequestStatus,
  StockRequestType,
  StockTransaction,
} from "@/types";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockIssueStore } from "@/store/useStockIssueStore";
import { canPerform } from "@/lib/permissions";
import { ReadOnlyRoleNotice, RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import {
  ISSUE_STORES,
  STOCK_REQUEST_STATUSES,
  STOCK_REQUEST_TYPES,
  formatDateTime,
  formatQty,
  requestIsIssuable,
  requestNeedsDecision,
  stockPriorityClass,
  stockRequestStatusClass,
  stockTransactionClass,
} from "@/lib/stock-issue-utils";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RaiseStockRequestDialog } from "@/components/stock/RaiseStockRequestDialog";
import { DirectIssueDialog } from "@/components/stock/DirectIssueDialog";
import { IssueRequestDrawer } from "@/components/stock/IssueRequestDrawer";

type TabKey = "requests" | "transactions";

interface ToastState {
  type: "success" | "error";
  message: string;
}

export default function IssueStockPage() {
  const role = useCatalogueStore((s) => s.role);
  const itemsById = useCatalogueStore((s) => s.itemsById);

  const requests = useStockIssueStore((s) => s.requests);
  const transactions = useStockIssueStore((s) => s.transactions);

  const canRaise = canPerform(role, "stockIssue.request");
  const canReview = canPerform(role, "stockIssue.review");
  const canDirect = canPerform(role, "stockIssue.directIssue");

  const [tab, setTab] = useState<TabKey>("requests");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [departmentFilter, setDepartmentFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");
  const [dateFilter, setDateFilter] = useState("");

  const [raiseOpen, setRaiseOpen] = useState(false);
  const [directOpen, setDirectOpen] = useState(false);
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const [selectedTransaction, setSelectedTransaction] =
    useState<StockTransaction | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  /** Chefs and kitchen staff only see their own requests; store roles see everything. */
  const visibleRequests = useMemo(() => {
    const ownRoles =
      role === "chef"
        ? ["Chef"]
        : role === "kitchen_head"
        ? ["Kitchen Head"]
        : role === "kitchen_floor"
        ? ["Kitchen Staff"]
        : null;
    return ownRoles
      ? requests.filter((r) => ownRoles.includes(r.requesterRole))
      : requests;
  }, [requests, role]);

  const departments = useMemo(
    () =>
      Array.from(
        new Set(
          visibleRequests.map((r) =>
            r.type === "Store-to-Store Transfer Request"
              ? `${r.sourceStore} → ${r.destinationStore ?? ""}`
              : r.department
          )
        )
      ).sort(),
    [visibleRequests]
  );

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleRequests.filter((request) => {
      if (statusFilter !== "All" && request.status !== statusFilter) return false;
      if (typeFilter !== "All" && request.type !== typeFilter) return false;
      if (dateFilter && request.requestDate.slice(0, 10) !== dateFilter)
        return false;
      const departmentKey =
        request.type === "Store-to-Store Transfer Request"
          ? `${request.sourceStore} → ${request.destinationStore ?? ""}`
          : request.department;
      if (departmentFilter !== "All" && departmentKey !== departmentFilter)
        return false;
      if (!q) return true;
      return (
        request.code.toLowerCase().includes(q) ||
        request.requestedBy.toLowerCase().includes(q) ||
        request.requesterRole.toLowerCase().includes(q) ||
        request.department.toLowerCase().includes(q) ||
        request.items.some((line) =>
          (itemsById[line.itemId]?.name ?? "").toLowerCase().includes(q)
        )
      );
    });
  }, [
    visibleRequests,
    statusFilter,
    typeFilter,
    dateFilter,
    departmentFilter,
    search,
    itemsById,
  ]);

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return transactions;
    return transactions.filter(
      (txn) =>
        txn.code.toLowerCase().includes(q) ||
        txn.fromStore.toLowerCase().includes(q) ||
        txn.toStoreOrDepartment.toLowerCase().includes(q) ||
        txn.createdBy.toLowerCase().includes(q) ||
        txn.lines.some((line) =>
          (itemsById[line.itemId]?.name ?? "").toLowerCase().includes(q)
        )
    );
  }, [transactions, search, itemsById]);

  const counts = useMemo(() => {
    const total = visibleRequests.length;
    const pending = visibleRequests.filter((r) =>
      requestNeedsDecision(r.status)
    ).length;
    const approved = visibleRequests.filter(
      (r) => r.status === "Approved" || r.status === "Partially Approved"
    ).length;
    const partial = visibleRequests.filter(
      (r) => r.status === "Partially Issued"
    ).length;
    const completed = visibleRequests.filter(
      (r) => r.status === "Issued" || r.status === "Transferred"
    ).length;
    const awaiting = visibleRequests.filter((r) =>
      requestIsIssuable(r.status)
    ).length;
    return { total, pending, approved, partial, completed, awaiting };
  }, [visibleRequests]);

  const requestQuantity = (request: StockRequest) =>
    request.items.reduce((sum, item) => sum + item.requestedQty, 0);

  const actionLabel = (request: StockRequest) => {
    if (!canReview) return "Track";
    if (requestNeedsDecision(request.status)) return "Review";
    if (requestIsIssuable(request.status)) return "Issue";
    return "View";
  };

  const summaryCards = [
    {
      label: "Total Requests",
      value: counts.total,
      icon: ClipboardList,
      color: "text-blue-600 bg-blue-50",
    },
    {
      label: "Pending Requests",
      value: counts.pending,
      icon: Clock,
      color: "text-amber-600 bg-amber-50",
    },
    {
      label: "Approved",
      value: counts.approved,
      icon: FileCheck2,
      color: "text-emerald-600 bg-emerald-50",
    },
    {
      label: "Partially Issued",
      value: counts.partial,
      icon: ArrowRightLeft,
      color: "text-violet-600 bg-violet-50",
    },
    {
      label: "Completed",
      value: counts.completed,
      icon: CheckCircle2,
      color: "text-teal-600 bg-teal-50",
    },
  ];

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("All");
    setDepartmentFilter("All");
    setTypeFilter("All");
    setDateFilter("");
  };

  const hasFilters =
    Boolean(search) ||
    statusFilter !== "All" ||
    departmentFilter !== "All" ||
    typeFilter !== "All" ||
    Boolean(dateFilter);

  return (
    <RoleAccessGate screen="S4" title="Issue Stock">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="font-heading text-2xl font-semibold text-slate-900">
              S4 · Issue Stock
            </h2>
            <p className="text-sm text-slate-500">
              Review stock requests, verify availability and issue or transfer stock
              between stores.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canRaise && (
              <Button className="gap-1.5" onClick={() => setRaiseOpen(true)}>
                <Plus className="h-4 w-4" /> New Request
              </Button>
            )}
            {canDirect && (
              <Button
                variant="outline"
                className="gap-1.5"
                onClick={() => setDirectOpen(true)}
              >
                <Zap className="h-4 w-4" /> Direct Issue
              </Button>
            )}
          </div>
        </div>

        {role === "purchase_manager" || role === "owner" ? (
          <ReadOnlyRoleNotice message="Stock issue transactions are managed by Store Keepers and Store Managers. You can review requests, availability and movement history here." />
        ) : role === "chef" ||
          role === "kitchen_head" ||
          role === "kitchen_floor" ? (
          <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">
            <PackageSearch className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Submit requests for your kitchen and track approval and issue status
              here. Stock is issued by the store team after verification.
            </span>
          </div>
        ) : (
          <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-700">
            <PackageCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>
              {counts.awaiting > 0
                ? `${counts.awaiting} approved request${counts.awaiting === 1 ? "" : "s"} awaiting stock issue. `
                : ""}
              Stock moves only when an issue or transfer is confirmed — never on
              submission or approval.
            </span>
          </div>
        )}

        {/* Summary cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {summaryCards.map((stat) => (
            <Card key={stat.label}>
              <CardContent className="flex items-center gap-3 p-4">
                <div
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
                    stat.color
                  )}
                >
                  <stat.icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">{stat.label}</p>
                  <p className="text-xl font-semibold text-slate-900">{stat.value}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Tabs + filters */}
        <Card>
          <CardContent className="space-y-4 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setTab("requests")}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                    tab === "requests"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  )}
                >
                  Stock Requests ({visibleRequests.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTab("transactions")}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                    tab === "transactions"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  )}
                >
                  Transaction History ({transactions.length})
                </button>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={
                      tab === "requests"
                        ? "Search request, product or requester..."
                        : "Search transaction, product or user..."
                    }
                    className="w-full pl-9 sm:w-72"
                  />
                </div>
                {hasFilters && (
                  <Button variant="ghost" size="sm" onClick={clearFilters}>
                    Clear
                  </Button>
                )}
              </div>
            </div>

            {tab === "requests" && (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger aria-label="Filter by status">
                    <SelectValue placeholder="All Statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Statuses</SelectItem>
                    {STOCK_REQUEST_STATUSES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {status}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                  <SelectTrigger aria-label="Filter by department">
                    <SelectValue placeholder="All Departments" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Departments</SelectItem>
                    {departments.map((department) => (
                      <SelectItem key={department} value={department}>
                        {department}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger aria-label="Filter by request type">
                    <SelectValue placeholder="All Request Types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Request Types</SelectItem>
                    {STOCK_REQUEST_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  aria-label="Filter by request date"
                />
              </div>
            )}

            {/* Requests table */}
            {tab === "requests" && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1180px] text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                      <th className="pb-3 pr-3 font-medium">Request ID</th>
                      <th className="pb-3 pr-3 font-medium">Requested By</th>
                      <th className="pb-3 pr-3 font-medium">User Role</th>
                      <th className="pb-3 pr-3 font-medium">
                        Department / Source Store
                      </th>
                      <th className="pb-3 pr-3 font-medium">Request Type</th>
                      <th className="pb-3 pr-3 font-medium">Products</th>
                      <th className="pb-3 pr-3 text-right font-medium">
                        Requested Qty
                      </th>
                      <th className="pb-3 pr-3 font-medium">Request Date</th>
                      <th className="pb-3 pr-3 font-medium">Priority</th>
                      <th className="pb-3 pr-3 font-medium">Status</th>
                      <th className="pb-3 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRequests.map((request) => (
                      <tr
                        key={request.id}
                        className="border-b border-slate-50 align-top transition-colors hover:bg-slate-50/70"
                      >
                        <td className="py-3 pr-3">
                          <button
                            type="button"
                            onClick={() => setActiveRequestId(request.id)}
                            className="font-mono text-xs font-semibold text-primary hover:underline"
                          >
                            {request.code}
                          </button>
                          {request.issueNumber && (
                            <p className="mt-0.5 text-[10px] text-slate-500">
                              {request.issueNumber}
                            </p>
                          )}
                          {request.transferNumber && (
                            <p className="mt-0.5 text-[10px] text-slate-500">
                              {request.transferNumber}
                            </p>
                          )}
                        </td>
                        <td className="py-3 pr-3 text-slate-700">
                          {request.requestedBy}
                        </td>
                        <td className="py-3 pr-3 text-slate-600">
                          {request.requesterRole}
                        </td>
                        <td className="py-3 pr-3 text-slate-600">
                          {request.type === "Store-to-Store Transfer Request" ? (
                            <span>
                              {request.sourceStore}{" "}
                              <span className="text-slate-400">→</span>{" "}
                              {request.destinationStore}
                            </span>
                          ) : (
                            <>
                              <p className="text-slate-800">{request.department}</p>
                              <p className="text-xs text-slate-500">
                                From {request.sourceStore}
                              </p>
                            </>
                          )}
                        </td>
                        <td className="py-3 pr-3 text-slate-600">{request.type}</td>
                        <td className="py-3 pr-3">
                          <p className="font-medium text-slate-800">
                            {request.items.length} item
                            {request.items.length === 1 ? "" : "s"}
                          </p>
                          <p className="max-w-[220px] truncate text-xs text-slate-500">
                            {request.items
                              .map(
                                (line) =>
                                  itemsById[line.itemId]?.name ?? line.itemId
                              )
                              .join(", ")}
                          </p>
                        </td>
                        <td className="py-3 pr-3 text-right text-slate-700">
                          {formatQty(requestQuantity(request))}
                        </td>
                        <td className="py-3 pr-3 text-slate-600">
                          {formatDateTime(request.requestDate)}
                        </td>
                        <td className="py-3 pr-3">
                          <Badge className={stockPriorityClass(request.priority)}>
                            {request.priority}
                          </Badge>
                        </td>
                        <td className="py-3 pr-3">
                          <Badge className={stockRequestStatusClass(request.status)}>
                            {request.status}
                          </Badge>
                          {request.rejectionReason && (
                            <p className="mt-1 max-w-[190px] text-[10px] text-red-600">
                              {request.rejectionReason}
                            </p>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <Button
                            size="sm"
                            variant={
                              canReview && requestNeedsDecision(request.status)
                                ? "default"
                                : "outline"
                            }
                            className="gap-1.5"
                            onClick={() => setActiveRequestId(request.id)}
                          >
                            {canReview ? (
                              <Eye className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowRight className="h-3.5 w-3.5" />
                            )}
                            {actionLabel(request)}
                          </Button>
                        </td>
                      </tr>
                    ))}
                    {filteredRequests.length === 0 && (
                      <tr>
                        <td
                          colSpan={11}
                          className="py-10 text-center text-sm text-slate-400"
                        >
                          No stock requests match these filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Transactions table */}
            {tab === "transactions" && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1080px] text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                      <th className="pb-3 pr-3 font-medium">Transaction ID</th>
                      <th className="pb-3 pr-3 font-medium">From Store</th>
                      <th className="pb-3 pr-3 font-medium">To Store / Department</th>
                      <th className="pb-3 pr-3 font-medium">Products</th>
                      <th className="pb-3 pr-3 text-right font-medium">Quantity</th>
                      <th className="pb-3 pr-3 font-medium">Transaction Type</th>
                      <th className="pb-3 pr-3 font-medium">Created By</th>
                      <th className="pb-3 pr-3 font-medium">Date</th>
                      <th className="pb-3 pr-3 font-medium">Status</th>
                      <th className="pb-3 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTransactions.map((txn) => (
                      <tr
                        key={txn.id}
                        className="border-b border-slate-50 align-top transition-colors hover:bg-slate-50/70"
                      >
                        <td className="py-3 pr-3">
                          <p className="font-mono text-xs font-semibold text-primary">
                            {txn.code}
                          </p>
                          {txn.requestCode && (
                            <p className="mt-0.5 text-[10px] text-slate-500">
                              {txn.requestCode}
                            </p>
                          )}
                        </td>
                        <td className="py-3 pr-3 text-slate-600">{txn.fromStore}</td>
                        <td className="py-3 pr-3 text-slate-700">
                          {txn.toStoreOrDepartment}
                        </td>
                        <td className="py-3 pr-3">
                          <p className="font-medium text-slate-800">
                            {txn.lines.length} item
                            {txn.lines.length === 1 ? "" : "s"}
                          </p>
                          <p className="max-w-[200px] truncate text-xs text-slate-500">
                            {txn.lines
                              .map(
                                (line) =>
                                  itemsById[line.itemId]?.name ?? line.itemId
                              )
                              .join(", ")}
                          </p>
                        </td>
                        <td className="py-3 pr-3 text-right text-slate-700">
                          {formatQty(
                            txn.lines.reduce((sum, line) => sum + line.qty, 0)
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          <Badge className={stockTransactionClass(txn.type)}>
                            {txn.type}
                          </Badge>
                        </td>
                        <td className="py-3 pr-3">
                          <p className="text-slate-700">{txn.createdBy}</p>
                          <p className="text-xs text-slate-500">
                            {txn.createdByRole}
                          </p>
                        </td>
                        <td className="py-3 pr-3 text-slate-600">
                          {formatDateTime(txn.createdAt)}
                        </td>
                        <td className="py-3 pr-3">
                          <Badge variant="success">{txn.status}</Badge>
                        </td>
                        <td className="py-3 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1.5"
                            onClick={() => setSelectedTransaction(txn)}
                          >
                            <Eye className="h-3.5 w-3.5" /> View
                          </Button>
                        </td>
                      </tr>
                    ))}
                    {filteredTransactions.length === 0 && (
                      <tr>
                        <td
                          colSpan={10}
                          className="py-10 text-center text-sm text-slate-400"
                        >
                          No stock transactions match this search.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <p className="text-[11px] text-slate-400">
          {ISSUE_STORES.join(" · ")} — internal transfers keep total hotel stock
          unchanged; issues to departments reduce source stock only.
        </p>
      </div>

      <RaiseStockRequestDialog
        open={raiseOpen}
        onOpenChange={setRaiseOpen}
        onCreated={(code) => {
          setTab("requests");
          setToast({
            type: "success",
            message: `Request ${code} submitted. The store team will verify availability.`,
          });
        }}
      />

      <DirectIssueDialog
        open={directOpen}
        onOpenChange={setDirectOpen}
        onCreated={(code) => {
          setTab("transactions");
          setToast({
            type: "success",
            message: `${code} recorded. Source stock and the stock ledger were updated.`,
          });
        }}
      />

      <IssueRequestDrawer
        requestId={activeRequestId}
        onClose={() => setActiveRequestId(null)}
        onToast={(type, message) => setToast({ type, message })}
      />

      {/* Transaction detail */}
      <Dialog
        open={Boolean(selectedTransaction)}
        onOpenChange={(open) => {
          if (!open) setSelectedTransaction(null);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Transaction {selectedTransaction?.code}</DialogTitle>
          </DialogHeader>
          {selectedTransaction && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                <div>
                  <p className="text-[10px] uppercase text-slate-400">Type</p>
                  <Badge className={stockTransactionClass(selectedTransaction.type)}>
                    {selectedTransaction.type}
                  </Badge>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-400">Status</p>
                  <p className="font-medium text-slate-800">
                    {selectedTransaction.status}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-400">From</p>
                  <p className="font-medium text-slate-800">
                    {selectedTransaction.fromStore}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-400">
                    To Store / Department
                  </p>
                  <p className="font-medium text-slate-800">
                    {selectedTransaction.toStoreOrDepartment}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-400">Created by</p>
                  <p className="font-medium text-slate-800">
                    {selectedTransaction.createdBy} ·{" "}
                    {selectedTransaction.createdByRole}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-400">Date</p>
                  <p className="font-medium text-slate-800">
                    {formatDateTime(selectedTransaction.createdAt)}
                  </p>
                </div>
                {selectedTransaction.requestCode && (
                  <div className="col-span-2">
                    <p className="text-[10px] uppercase text-slate-400">
                      Linked request
                    </p>
                    <p className="font-medium text-slate-800">
                      {selectedTransaction.requestCode}
                    </p>
                  </div>
                )}
                {selectedTransaction.remarks && (
                  <div className="col-span-2">
                    <p className="text-[10px] uppercase text-slate-400">Remarks</p>
                    <p className="text-slate-700">{selectedTransaction.remarks}</p>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Product</th>
                      <th className="px-3 py-2 text-right font-medium">Quantity</th>
                      <th className="px-3 py-2 text-left font-medium">Unit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedTransaction.lines.map((line) => (
                      <tr key={line.itemId} className="border-t border-slate-100">
                        <td className="px-3 py-2 text-slate-800">
                          {itemsById[line.itemId]?.name ?? line.itemId}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-slate-900">
                          {formatQty(line.qty)}
                        </td>
                        <td className="px-3 py-2 text-slate-500">{line.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                Linked stock ledger entries were posted with this transaction.
                {selectedTransaction.type === "Transfer"
                  ? " Total hotel stock is unchanged by this internal transfer."
                  : " Source store stock was reduced."}
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-[70] w-full max-w-sm">
          <div
            className={cn(
              "flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-lg",
              toast.type === "success"
                ? "border-emerald-200 bg-white text-emerald-800"
                : "border-red-200 bg-white text-red-800"
            )}
            role="status"
          >
            {toast.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <X className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            )}
            <span className="flex-1">{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="rounded p-0.5 text-slate-400 hover:text-slate-700"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </RoleAccessGate>
  );
}
