import { UserRole } from "@/types";
import { canPerform } from "@/lib/permissions";
import {
  CreditNote,
  PaymentStatus,
  ProcurementScreenId,
  PurchaseOrderStatus,
  PurchaseRequestStatus,
  RequisitionPriority,
  StockInEntry,
  VendorBill,
  VendorPayment,
} from "@/types/procurement";

export function formatINR(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case "admin":
      return "Admin";
    case "manager":
      return "Manager";
    case "cashier":
      return "Cashier";
    case "purchase_manager":
      return "Purchase Manager";
    case "store_manager":
      return "Store Manager";
    case "store_keeper":
      return "Store Keeper";
    case "chef":
      return "Chef";
    case "kitchen_head":
      return "Kitchen Head";
    case "kitchen_floor":
      return "Kitchen Floor";
    case "quality_staff":
      return "Quality Staff";
    case "accounts":
      return "Accounts";
    case "owner":
      return "Owner";
  }
}

export interface BillFinancials {
  totalPaid: number;
  totalCredited: number;
  netPayable: number;
  remainingBalance: number;
  paymentStatus: PaymentStatus;
}

export function computeBillFinancials(
  bill: VendorBill,
  payments: VendorPayment[],
  creditNotes: CreditNote[]
): BillFinancials {
  const totalPaid = payments
    .filter((p) => p.billId === bill.id)
    .reduce((sum, p) => sum + p.amount, 0);
  const totalCredited = creditNotes
    .filter((c) => c.billId === bill.id)
    .reduce((sum, c) => sum + c.amount, 0);
  const netPayable = Math.max(0, round2(bill.billedAmount - totalCredited));
  const remainingBalance = Math.max(0, round2(netPayable - totalPaid));

  let paymentStatus: PaymentStatus = "Unpaid";
  if (totalPaid > 0 && remainingBalance <= 0.01) {
    paymentStatus = "Paid";
  } else if (totalPaid > 0) {
    paymentStatus = "Partly Paid";
  }

  return {
    totalPaid: round2(totalPaid),
    totalCredited: round2(totalCredited),
    netPayable,
    remainingBalance,
    paymentStatus,
  };
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export interface BillVariance {
  baselineAmount: number;
  varianceAmount: number;
  variancePct: number;
  withinTolerance: boolean; // <= 2%
}

export function computeBillVariance(bill: VendorBill): BillVariance {
  // Baseline is the accepted goods value; quoted amounts are legacy history only.
  const baseline = bill.receivedAmount > 0 ? bill.receivedAmount : bill.billedAmount;
  const varianceAmount = round2(bill.billedAmount - baseline);
  const variancePct =
    baseline > 0 ? round2((varianceAmount / baseline) * 100) : 0;
  const withinTolerance = Math.abs(variancePct) <= 2;
  return {
    baselineAmount: round2(baseline),
    varianceAmount,
    variancePct,
    withinTolerance,
  };
}

export interface StatementLedgerRow {
  id: string;
  date: string;
  type: "Bill" | "Credit Note" | "Void Reversal" | "Payment";
  reference: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
  sortOrder: number;
  createdAt: string;
}

export interface VendorStatementSummary {
  totalBilled: number;
  totalPaid: number;
  totalCredited: number;
  totalVoided: number;
  outstandingBalance: number;
  rows: StatementLedgerRow[];
}

export function computeVendorStatement(
  vendorId: string,
  bills: VendorBill[],
  payments: VendorPayment[],
  creditNotes: CreditNote[]
): VendorStatementSummary {
  const rawRows: Omit<StatementLedgerRow, "runningBalance">[] = [];

  let totalBilled = 0;
  let totalVoided = 0;

  for (const bill of bills) {
    if (bill.vendorId !== vendorId) continue;
    if (bill.status === "Approved" || (bill.status === "Voided" && bill.wasApprovedBeforeVoid)) {
      totalBilled = round2(totalBilled + bill.billedAmount);
      rawRows.push({
        id: `stmt-bill-${bill.id}`,
        date: bill.billDate,
        type: "Bill",
        reference: bill.billNumber,
        description: `Vendor Bill ${bill.billNumber}`,
        debit: 0,
        credit: bill.billedAmount,
        sortOrder: 1,
        createdAt: bill.createdAt,
      });

      if (bill.status === "Voided" && bill.wasApprovedBeforeVoid) {
        totalVoided = round2(totalVoided + bill.billedAmount);
        rawRows.push({
          id: `stmt-void-${bill.id}`,
          date: bill.voidedAt ? bill.voidedAt.slice(0, 10) : bill.billDate,
          type: "Void Reversal",
          reference: `VOID-${bill.billNumber}`,
          description: `Reversal for voided bill ${bill.billNumber}${bill.voidReason ? ` (${bill.voidReason})` : ""}`,
          debit: bill.billedAmount,
          credit: 0,
          sortOrder: 3,
          createdAt: bill.voidedAt || bill.createdAt,
        });
      }
    }
  }

  let totalCredited = 0;
  for (const cn of creditNotes) {
    if (cn.vendorId !== vendorId) continue;
    totalCredited = round2(totalCredited + cn.amount);
    rawRows.push({
      id: `stmt-cn-${cn.id}`,
      date: cn.date,
      type: "Credit Note",
      reference: cn.creditNoteNumber,
      description: `${cn.reasonType}: ${cn.reason}`,
      debit: cn.amount,
      credit: 0,
      sortOrder: 2,
      createdAt: cn.createdAt,
    });
  }

  let totalPaid = 0;
  for (const pay of payments) {
    if (pay.vendorId !== vendorId) continue;
    totalPaid = round2(totalPaid + pay.amount);
    rawRows.push({
      id: `stmt-pay-${pay.id}`,
      date: pay.paymentDate,
      type: "Payment",
      reference: pay.reference,
      description: `${pay.mode}`,
      debit: pay.amount,
      credit: 0,
      sortOrder: 4,
      createdAt: pay.createdAt,
    });
  }

  rawRows.sort((a, b) => {
    const d = a.date.localeCompare(b.date);
    if (d !== 0) return d;
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.createdAt.localeCompare(b.createdAt);
  });

  let balance = 0;
  const rows: StatementLedgerRow[] = rawRows.map((r) => {
    balance = round2(balance + r.credit - r.debit);
    return { ...r, runningBalance: balance };
  });

  return {
    totalBilled,
    totalPaid,
    totalCredited,
    totalVoided,
    outstandingBalance: balance,
    rows,
  };
}

export interface PriceWatchAnalysis {
  avgLast5: number;
  latestPrice: number;
  previousPrice: number;
  sampleCount: number;
  deviationPct: number;
  isOutlier: boolean;
  direction: "up" | "down" | "stable";
  history: { date: string; price: number; vendorId: string; ref: string }[];
}

export function analyzeItemPriceWatch(
  itemId: string,
  stockIns: StockInEntry[],
  thresholdPct = 8
): PriceWatchAnalysis | null {
  const valid = stockIns
    .filter(
      (s) =>
        s.itemId === itemId &&
        (s.entryType === "po_receipt" || s.entryType === "direct_stock_in") &&
        s.verificationStatus !== "Rejected"
    )
    .sort((a, b) => a.receivedDate.localeCompare(b.receivedDate) || a.createdAt.localeCompare(b.createdAt));

  if (valid.length === 0) return null;

  const last5 = valid.slice(-5);
  const latest = valid[valid.length - 1];
  const prev = valid.length >= 2 ? valid[valid.length - 2] : latest;

  const baselineSlice = valid.length > 5 ? valid.slice(-6, -1) : last5;
  const avgLast5 = round2(
    baselineSlice.reduce((sum, s) => sum + s.receivedBaseUnitPrice, 0) / baselineSlice.length
  );

  const deviationPct =
    avgLast5 > 0 ? round2(((latest.receivedBaseUnitPrice - avgLast5) / avgLast5) * 100) : 0;

  const isOutlier = valid.length >= 2 && Math.abs(deviationPct) >= thresholdPct;
  const direction: "up" | "down" | "stable" =
    deviationPct >= thresholdPct ? "up" : deviationPct <= -thresholdPct ? "down" : "stable";

  return {
    avgLast5,
    latestPrice: round2(latest.receivedBaseUnitPrice),
    previousPrice: round2(prev.receivedBaseUnitPrice),
    sampleCount: last5.length,
    deviationPct,
    isOutlier,
    direction,
    history: valid.map((s) => ({
      date: s.receivedDate,
      price: round2(s.receivedBaseUnitPrice),
      vendorId: s.vendorId,
      ref: s.referenceCode,
    })),
  };
}

// ---------------------------------------------------------------------------
// Role-Based Access Control
// ---------------------------------------------------------------------------

// Permissions live in one place; these exports are kept so existing imports
// across the pages keep working without duplicating role logic.
export {
  canViewScreen,
  canPerform,
  allowedRolesLabel,
  defaultRouteForRole,
  hasAnyScreen,
  screenForPath,
  ROLE_LABELS,
  SCREEN_PERMISSIONS,
  SCREEN_LABELS,
  ACTION_PERMISSIONS,
  PERMISSION_LABELS,
} from "@/lib/permissions";
export type {
  CatalogueScreenId,
  PermissionAction,
  ScreenId,
} from "@/lib/permissions";

export const ROLE_PERMISSIONS = {
  canCreatePR: (r: UserRole) => canPerform(r, "pr.create"),
  canReviewRequisition: (r: UserRole) => canPerform(r, "pr.review"),
  canPlacePurchaseOrder: (r: UserRole) => canPerform(r, "po.place"),
  canSubmitQuote: (r: UserRole) => canPerform(r, "pr.submitQuote"),
  canReceiveGoods: (r: UserRole) => canPerform(r, "goods.receive"),
  canManageVendors: (r: UserRole) => canPerform(r, "vendor.manage"),
  canDirectStockIn: (r: UserRole) => canPerform(r, "stockIn.direct"),
  canApproveBills: (r: UserRole) => canPerform(r, "bill.approve"),
  canRecordPayment: (r: UserRole) => canPerform(r, "payment.record"),
  canManageDuplicates: (r: UserRole) => canPerform(r, "duplicate.manage"),
  canCreateCreditNote: (r: UserRole) => canPerform(r, "creditNote.manage"),
  canCreateVendorBill: (r: UserRole) => canPerform(r, "bill.create"),
};

export function requestStatusBadgeClass(status: PurchaseRequestStatus | string): string {
  switch (status) {
    case "Draft":
      return "bg-slate-100 text-slate-700 border-transparent";
    case "Submitted":
    case "Pending Review":
    case "Placed":
      return "bg-blue-100 text-blue-800 border-transparent";
    case "Approved":
    case "Partially Approved":
      return "bg-indigo-100 text-indigo-800 border-transparent";
    case "Quoted":
    case "Partially Ordered":
      return "bg-amber-100 text-amber-800 border-transparent";
    case "Ordered":
      return "bg-violet-100 text-violet-800 border-transparent";
    case "Completed":
    case "Delivered":
      return "bg-emerald-100 text-emerald-800 border-transparent";
    case "Rejected":
    case "Cancelled":
      return "bg-red-100 text-red-800 border-transparent";
    default:
      return "bg-slate-100 text-slate-800 border-transparent";
  }
}

export function poStatusBadgeClass(status: PurchaseOrderStatus | string): string {
  switch (status) {
    case "Draft":
      return "bg-slate-100 text-slate-700 border-transparent";
    case "Pending Approval":
      return "bg-amber-100 text-amber-800 border-transparent";
    case "Ordered":
    case "Placed":
    case "Acknowledged":
      return "bg-blue-100 text-blue-800 border-transparent";
    case "Partially Delivered":
      return "bg-violet-100 text-violet-800 border-transparent";
    case "Delivered":
      return "bg-emerald-100 text-emerald-800 border-transparent";
    case "Cancelled":
      return "bg-red-100 text-red-800 border-transparent";
    default:
      return "bg-slate-100 text-slate-800 border-transparent";
  }
}

export function priorityBadgeClass(priority: RequisitionPriority | string): string {
  switch (priority) {
    case "Urgent":
      return "bg-red-100 text-red-800 border-transparent";
    case "High":
      return "bg-amber-100 text-amber-800 border-transparent";
    case "Normal":
      return "bg-slate-100 text-slate-700 border-transparent";
    case "Low":
      return "bg-emerald-50 text-emerald-700 border-transparent";
    default:
      return "bg-slate-100 text-slate-700 border-transparent";
  }
}

export function inspectionStatusBadgeClass(status: string): string {
  switch (status) {
    case "Pending Inspection":
      return "bg-amber-100 text-amber-800 border-transparent";
    case "Accepted":
      return "bg-emerald-100 text-emerald-800 border-transparent";
    case "Partially Accepted":
      return "bg-orange-100 text-orange-800 border-transparent";
    case "Rejected":
      return "bg-red-100 text-red-800 border-transparent";
    default:
      return "bg-slate-100 text-slate-800 border-transparent";
  }
}

export function billStatusBadgeClass(status: string): string {
  switch (status) {
    case "Pending":
      return "bg-amber-100 text-amber-800 border-transparent";
    case "Approved":
      return "bg-emerald-100 text-emerald-800 border-transparent";
    case "Cancelled":
      return "bg-slate-200 text-slate-700 border-transparent";
    case "Voided":
      return "bg-red-100 text-red-800 border-transparent";
    default:
      return "bg-slate-100 text-slate-800 border-transparent";
  }
}

export function paymentStatusBadgeClass(status: PaymentStatus): string {
  switch (status) {
    case "Paid":
      return "bg-emerald-100 text-emerald-800 border-transparent";
    case "Partly Paid":
      return "bg-blue-100 text-blue-800 border-transparent";
    case "Unpaid":
      return "bg-rose-100 text-rose-800 border-transparent";
  }
}
