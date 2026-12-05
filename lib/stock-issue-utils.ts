import type {
  StockOutlet,
  StockRequest,
  StockRequestItemStatus,
  StockRequestPriority,
  StockRequestStatus,
  StockRequestType,
  StockTransactionType,
  UserRole,
} from "@/types";

export const STOCK_REQUEST_TYPES: StockRequestType[] = [
  "Kitchen Stock Request",
  "Department Stock Request",
  "Store-to-Store Transfer Request",
];

export const STOCK_REQUEST_STATUSES: StockRequestStatus[] = [
  "Pending",
  "Under Review",
  "Approved",
  "Partially Approved",
  "Partially Issued",
  "Issued",
  "Transferred",
  "Rejected",
];

export const STOCK_DEPARTMENTS = [
  "Main Kitchen",
  "Bakery",
  "Banquet Kitchen",
  "F&B Service",
  "Housekeeping",
  "Maintenance",
  "Front Office",
  "Main Store",
];

export const STOCK_DESTINATIONS = [
  "Main Kitchen",
  "Bakery",
  "Banquet Kitchen",
  "F&B Service",
  "Housekeeping",
  "Maintenance",
  "Front Office",
];

export const STOCK_PURPOSES = [
  "Kitchen Consumption",
  "Housekeeping Use",
  "Maintenance",
  "Wastage",
  "Other",
] as const;

export const ISSUE_STORES: StockOutlet[] = ["Main Store", "Outlet A", "Outlet B"];

export function stockRequestStatusClass(status: StockRequestStatus): string {
  switch (status) {
    case "Pending":
      return "border-transparent bg-amber-100 text-amber-800";
    case "Under Review":
      return "border-transparent bg-blue-100 text-blue-800";
    case "Approved":
      return "border-transparent bg-emerald-100 text-emerald-800";
    case "Partially Approved":
      return "border-transparent bg-teal-100 text-teal-800";
    case "Partially Issued":
      return "border-transparent bg-violet-100 text-violet-800";
    case "Issued":
      return "border-transparent bg-emerald-100 text-emerald-800";
    case "Transferred":
      return "border-transparent bg-indigo-100 text-indigo-800";
    case "Rejected":
      return "border-transparent bg-red-100 text-red-800";
    default:
      return "border-transparent bg-slate-100 text-slate-700";
  }
}

export function stockRequestItemStatusClass(
  status: StockRequestItemStatus
): string {
  switch (status) {
    case "Approved":
      return "border-transparent bg-emerald-100 text-emerald-800";
    case "Partially Approved":
      return "border-transparent bg-teal-100 text-teal-800";
    case "Issued":
      return "border-transparent bg-indigo-100 text-indigo-800";
    case "Rejected":
      return "border-transparent bg-red-100 text-red-800";
    default:
      return "border-transparent bg-slate-100 text-slate-700";
  }
}

export function stockPriorityClass(priority: StockRequestPriority): string {
  switch (priority) {
    case "Urgent":
      return "border-transparent bg-red-100 text-red-800";
    case "Low":
      return "border-transparent bg-slate-100 text-slate-600";
    default:
      return "border-transparent bg-blue-50 text-blue-700";
  }
}

export function stockTransactionClass(type: StockTransactionType): string {
  switch (type) {
    case "Issue":
      return "border-transparent bg-violet-100 text-violet-800";
    case "Transfer":
      return "border-transparent bg-indigo-100 text-indigo-800";
    default:
      return "border-transparent bg-cyan-100 text-cyan-800";
  }
}

export function formatQty(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return Number(value.toFixed(2)).toLocaleString("en-IN");
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Identity used for the prototype's session role. */
export function identityForRole(role: UserRole): { name: string; role: string } {
  switch (role) {
    case "chef":
      return { name: "Chef Arjun Mehta", role: "Chef" };
    case "kitchen_head":
      return { name: "Arjun Mehta", role: "Kitchen Head" };
    case "kitchen_floor":
      return { name: "Meera Krishnan", role: "Kitchen Staff" };
    case "store_keeper":
      return { name: "Rakesh Pillai", role: "Store Keeper" };
    case "store_manager":
      return { name: "Meera Iyer", role: "Store Manager" };
    case "purchase_manager":
      return { name: "Nikhil Varma", role: "Purchase Manager" };
    case "admin":
      return { name: "Admin", role: "Admin" };
    default:
      return { name: "HotelPro User", role: "Staff" };
  }
}

export function requestedTotal(request: StockRequest): number {
  return request.items.reduce(
    (sum, item) =>
      sum + (item.approvedQty > 0 ? item.approvedQty : item.requestedQty),
    0
  );
}

export function approvedTotal(request: StockRequest): number {
  return request.items
    .filter((item) => item.status !== "Rejected")
    .reduce((sum, item) => sum + item.approvedQty, 0);
}

export function issuedTotal(request: StockRequest): number {
  return request.items.reduce((sum, item) => sum + item.issuedQty, 0);
}

export function requestNeedsDecision(status: StockRequestStatus): boolean {
  return status === "Pending" || status === "Under Review";
}

export function requestIsIssuable(status: StockRequestStatus): boolean {
  return (
    status === "Approved" ||
    status === "Partially Approved" ||
    status === "Partially Issued"
  );
}
