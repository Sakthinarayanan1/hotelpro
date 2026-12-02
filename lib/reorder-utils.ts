import type {
  ReplenishmentItemStatus,
  ReplenishmentRequest,
  ReplenishmentStatus,
  Vendor,
  VendorProductPrice,
} from "@/types";

export const ACTIVE_REPLENISHMENT_STATUSES: ReplenishmentStatus[] = [
  "Pending Review",
  "Under Review",
  "Vendor Selection",
];

/** Target stock after replenishment: twice the configured reorder level. */
export function targetStockFor(reorderLevel: number): number {
  return Math.max(0, reorderLevel * 2);
}

/** Suggested Order Quantity = Target Stock − Current Stock. */
export function suggestedOrderQuantity(total: number, reorderLevel: number): number {
  return Math.max(0, Math.ceil(targetStockFor(reorderLevel) - total));
}

export function daysOfCover(total: number, dailyConsumption: number): number | null {
  if (!(dailyConsumption > 0)) return null;
  return Math.max(0, total / dailyConsumption);
}

export type StockCondition = "Out of Stock" | "Critical" | "Low Stock" | "Healthy";

export function stockCondition(total: number, reorderLevel: number): StockCondition {
  if (total <= 0) return "Out of Stock";
  if (total <= reorderLevel / 2) return "Critical";
  if (total <= reorderLevel) return "Low Stock";
  return "Healthy";
}

export function conditionBadgeClass(condition: StockCondition): string {
  switch (condition) {
    case "Out of Stock":
      return "border-transparent bg-red-100 text-red-800";
    case "Critical":
      return "border-transparent bg-orange-100 text-orange-800";
    case "Low Stock":
      return "border-transparent bg-amber-100 text-amber-800";
    default:
      return "border-transparent bg-emerald-100 text-emerald-800";
  }
}

/** Reorder levels that cover 7, 14 and 30 days of consumption. */
export function suggestedReorderLevels(dailyConsumption: number): number[] {
  if (!(dailyConsumption > 0)) return [];
  const values = [7, 14, 30].map((days) => Math.ceil(dailyConsumption * days));
  return values.filter((value, index) => values.indexOf(value) === index);
}

export function replenishmentStatusBadgeClass(status: ReplenishmentStatus): string {
  switch (status) {
    case "Pending Review":
      return "border-transparent bg-amber-100 text-amber-800";
    case "Under Review":
      return "border-transparent bg-blue-100 text-blue-800";
    case "Vendor Selection":
      return "border-transparent bg-indigo-100 text-indigo-800";
    case "Partially Ordered":
      return "border-transparent bg-violet-100 text-violet-800";
    case "Fully Ordered":
      return "border-transparent bg-emerald-100 text-emerald-800";
    case "Rejected":
      return "border-transparent bg-red-100 text-red-800";
    default:
      return "border-transparent bg-slate-100 text-slate-700";
  }
}

export function replenishmentItemStatusBadgeClass(
  status: ReplenishmentItemStatus
): string {
  switch (status) {
    case "Approved":
      return "border-transparent bg-emerald-100 text-emerald-800";
    case "Rejected":
      return "border-transparent bg-red-100 text-red-800";
    default:
      return "border-transparent bg-amber-100 text-amber-800";
  }
}

export function reorderPriorityBadgeClass(priority: string): string {
  return priority === "Urgent"
    ? "border-transparent bg-red-100 text-red-800"
    : "border-transparent bg-slate-100 text-slate-700";
}

export function requestItemCount(request: ReplenishmentRequest): number {
  return request.items.length;
}

export function requestTotalQty(request: ReplenishmentRequest): number {
  return request.items.reduce((sum, item) => sum + item.requestedQty, 0);
}

/**
 * Preferred vendor: lowest known vendor price for the product/pack, otherwise
 * the first vendor mapped on the catalogue product.
 */
export function preferredVendorFor(params: {
  itemId: string;
  packId?: string;
  itemVendors: string[];
  vendors: Vendor[];
  vendorPrices: VendorProductPrice[];
}): Vendor | undefined {
  const { itemId, packId, itemVendors, vendors, vendorPrices } = params;
  const prices = vendorPrices
    .filter((vp) => vp.itemId === itemId && (!packId || vp.packId === packId))
    .sort((a, b) => a.unitPrice - b.unitPrice);
  if (prices.length > 0) {
    const vendor = vendors.find((v) => v.id === prices[0].vendorId);
    if (vendor) return vendor;
  }
  return vendors.find((v) => itemVendors.includes(v.name));
}

export function formatQty(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return Number.isInteger(value)
    ? value.toLocaleString("en-IN")
    : value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}
