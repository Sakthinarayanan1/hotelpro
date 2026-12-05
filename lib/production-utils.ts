import { round2 } from "@/lib/procurement-utils";
import type {
  ProductionBatch,
  ProductionOutlet,
  ProductionPlanStatus,
  ProductionSourceType,
} from "@/types/recipes";

export const PRODUCTION_OUTLETS: ProductionOutlet[] = [
  "Main Kitchen",
  "Outlet A",
  "Outlet B",
  "Banquet",
];

export const DEFAULT_PLAN_DATE = "2026-12-03";

export function productionPlanBadgeClass(status: ProductionPlanStatus): string {
  switch (status) {
    case "Pending Stock Verification":
      return "bg-slate-100 text-slate-700 border-transparent";
    case "Stock Verified":
      return "bg-emerald-100 text-emerald-800 border-transparent";
    case "Shortage Flagged":
      return "bg-red-100 text-red-800 border-transparent";
    case "Batches Created":
      return "bg-indigo-100 text-indigo-800 border-transparent";
    case "Completed":
      return "bg-emerald-600 text-white border-transparent";
  }
}

export function isDailySource(source?: ProductionSourceType): boolean {
  return source === "DAILY_PRODUCTION" || source === "Daily Demand";
}

export function isEventSource(source?: ProductionSourceType): boolean {
  return source === "EVENT_PRODUCTION" || source === "Special Order";
}

export function productionSourceLabel(source?: ProductionSourceType): string {
  if (isEventSource(source)) return "Event Order";
  if (isDailySource(source)) return "Daily Forecast";
  return "Legacy / Direct";
}

export function sourceBadgeClass(source?: ProductionSourceType): string {
  return isEventSource(source)
    ? "bg-purple-100 text-purple-800 border-transparent"
    : "bg-sky-100 text-sky-800 border-transparent";
}

export function batchSourceLabel(batch: ProductionBatch): string {
  if (isEventSource(batch.sourceType)) {
    return batch.sourceRefLabel ?? "Event Order";
  }
  if (isDailySource(batch.sourceType)) {
    return batch.sourceRefLabel ?? batch.outlet;
  }
  return "Legacy / Direct";
}

export function sumDistributed(batch: ProductionBatch): number {
  return round2(
    (batch.distributions ?? []).reduce((sum, d) => sum + d.qty, 0)
  );
}

export function formatQty(qty: number, unit?: string): string {
  return `${round2(qty)}${unit ? ` ${unit}` : ""}`;
}

export function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}
