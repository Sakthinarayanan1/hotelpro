import type {
  CustomerOrderStatus,
  OrderPlanStatus,
  UrgentRequestStatus,
} from "@/types/order-planning";
import type { StockItem } from "@/types/stock";

type BadgeVariant = "default" | "secondary" | "destructive" | "outline" | "success";

export function planBadgeVariant(status: OrderPlanStatus): BadgeVariant {
  if (status === "Completed") return "success";
  if (status === "Preparing" || status === "Accepted" || status === "Assigned to Chef")
    return "default";
  if (status.includes("Shortage")) return "destructive";
  return "outline";
}

export function orderBadgeVariant(status: CustomerOrderStatus): BadgeVariant {
  if (status === "Completed") return "success";
  if (status.includes("Shortage")) return "destructive";
  if (status === "In Kitchen") return "default";
  return "outline";
}

export function urgentBadgeVariant(status: UrgentRequestStatus): BadgeVariant {
  if (status === "Fulfilled") return "success";
  if (status === "Purchase Requested") return "destructive";
  if (status === "Pending Store Manager") return "outline";
  return "secondary";
}

export function formatQty(qty: number): string {
  return Number.isInteger(qty)
    ? String(qty)
    : qty.toFixed(2).replace(/\.?0+$/, "");
}

export function formatDateTime(iso: string): string {
  if (!iso) return "—";
  return iso.slice(0, 16).replace("T", " ");
}

export const STORE_LOCATIONS = ["Main Store", "Outlet A", "Outlet B"] as const;

/** Available balance per location for an item, in base units. */
export function stockLocations(item?: StockItem) {
  return [
    { location: "Main Store" as const, qty: item?.storeStock ?? 0 },
    { location: "Outlet A" as const, qty: item?.outletStock["Outlet A"] ?? 0 },
    { location: "Outlet B" as const, qty: item?.outletStock["Outlet B"] ?? 0 },
  ];
}

export function hasOpenShortage(plan: { requirements: { shortageQty: number }[] }): boolean {
  return plan.requirements.some((r) => r.shortageQty > 0);
}
