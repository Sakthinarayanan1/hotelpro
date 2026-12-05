import { initialRecipes } from "@/lib/recipe-mock-data";
import { getApprovedVersion } from "@/lib/recipe-utils";
import { round2 } from "@/lib/procurement-utils";
import type {
  DemandCalendarEvent,
  MealPeriod,
  SalesRecord,
} from "@/types/sales";

export const SALES_HISTORY_END = "2026-12-02";
export const SALES_HISTORY_DAYS = 90;

const OUTLETS = ["Main Kitchen", "Outlet A", "Outlet B", "Banquet"] as const;

interface MenuDemandSpec {
  recipeId: string;
  mealPeriod: MealPeriod;
  /** Typical daily covers / kg per outlet before day-of-week and trend. */
  baseByOutlet: Record<(typeof OUTLETS)[number], number>;
  /** Recent 3-week trend applied to the tail of the history. */
  trendPct: number;
}

const MENU_DEMAND: MenuDemandSpec[] = [
  {
    recipeId: "rcp-2",
    mealPeriod: "Breakfast",
    baseByOutlet: { "Main Kitchen": 1000, "Outlet A": 650, "Outlet B": 420, Banquet: 220 },
    trendPct: 6,
  },
  {
    recipeId: "rcp-9",
    mealPeriod: "Breakfast",
    baseByOutlet: { "Main Kitchen": 180, "Outlet A": 120, "Outlet B": 95, Banquet: 70 },
    trendPct: 1,
  },
  {
    recipeId: "rcp-8",
    mealPeriod: "Lunch",
    baseByOutlet: { "Main Kitchen": 22, "Outlet A": 14, "Outlet B": 10, Banquet: 18 },
    trendPct: 3,
  },
  {
    recipeId: "rcp-7",
    mealPeriod: "Lunch",
    baseByOutlet: { "Main Kitchen": 18, "Outlet A": 12, "Outlet B": 8, Banquet: 16 },
    trendPct: 2,
  },
  {
    recipeId: "rcp-11",
    mealPeriod: "Lunch",
    baseByOutlet: { "Main Kitchen": 10, "Outlet A": 7, "Outlet B": 5, Banquet: 9 },
    trendPct: 0,
  },
  {
    recipeId: "rcp-12",
    mealPeriod: "Lunch",
    baseByOutlet: { "Main Kitchen": 8, "Outlet A": 5, "Outlet B": 4, Banquet: 7 },
    trendPct: -2,
  },
  {
    recipeId: "rcp-8",
    mealPeriod: "Dinner",
    baseByOutlet: { "Main Kitchen": 18, "Outlet A": 11, "Outlet B": 8, Banquet: 14 },
    trendPct: 2,
  },
  {
    recipeId: "rcp-7",
    mealPeriod: "Dinner",
    baseByOutlet: { "Main Kitchen": 20, "Outlet A": 13, "Outlet B": 9, Banquet: 17 },
    trendPct: 4,
  },
  {
    recipeId: "rcp-10",
    mealPeriod: "Dinner",
    baseByOutlet: { "Main Kitchen": 35, "Outlet A": 22, "Outlet B": 16, Banquet: 28 },
    trendPct: -3,
  },
  {
    recipeId: "rcp-11",
    mealPeriod: "Dinner",
    baseByOutlet: { "Main Kitchen": 9, "Outlet A": 6, "Outlet B": 4, Banquet: 8 },
    trendPct: 1,
  },
  {
    recipeId: "rcp-12",
    mealPeriod: "Dinner",
    baseByOutlet: { "Main Kitchen": 7, "Outlet A": 4, "Outlet B": 3, Banquet: 6 },
    trendPct: 0,
  },
];

const DAY_OF_WEEK_FACTORS: Record<MealPeriod, number[]> = {
  // Sun, Mon, Tue, Wed, Thu, Fri, Sat
  Breakfast: [1.05, 0.92, 0.95, 1.0, 1.02, 1.08, 1.12],
  Lunch: [0.96, 0.98, 1.0, 1.02, 1.03, 1.05, 0.98],
  Dinner: [1.03, 0.9, 0.94, 1.0, 1.02, 1.14, 1.16],
};

function hashUnit(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function qtyForUnit(qty: number, unit: string): number {
  return unit === "NOS" ? Math.max(0, Math.round(qty)) : Math.max(0, round2(qty));
}

export function buildInitialSalesRecords(): SalesRecord[] {
  const records: SalesRecord[] = [];
  const end = new Date(`${SALES_HISTORY_END}T12:00:00.000Z`);

  for (const spec of MENU_DEMAND) {
    const recipe = initialRecipes.find((r) => r.id === spec.recipeId);
    const version = recipe ? getApprovedVersion(recipe) : undefined;
    if (!recipe || !version) continue;

    for (const outlet of OUTLETS) {
      const base = spec.baseByOutlet[outlet];
      for (let daysAgo = SALES_HISTORY_DAYS - 1; daysAgo >= 0; daysAgo--) {
        const date = new Date(end);
        date.setUTCDate(date.getUTCDate() - daysAgo);
        const dateStr = date.toISOString().slice(0, 10);
        const dow = date.getUTCDay();
        const noise = 0.92 + hashUnit(`${dateStr}|${outlet}|${spec.recipeId}|${spec.mealPeriod}`) * 0.16;
        const trend =
          daysAgo <= 21
            ? 1 + (spec.trendPct / 100) * (1 - daysAgo / 21)
            : 1;
        const qty = qtyForUnit(
          base * DAY_OF_WEEK_FACTORS[spec.mealPeriod][dow] * trend * noise,
          version.outputUnit
        );
        if (qty <= 0) continue;
        records.push({
          id: `sale-${dateStr}-${outlet}-${spec.mealPeriod}-${recipe.outputItemId}`,
          date: dateStr,
          outlet,
          mealPeriod: spec.mealPeriod,
          itemId: recipe.outputItemId,
          qty,
          unit: version.outputUnit,
          source: "Sample seed",
          createdAt: `${dateStr}T21:00:00.000Z`,
        });
      }
    }
  }

  return records;
}

export const initialSalesRecords = buildInitialSalesRecords();

export const initialDemandCalendarEvents: DemandCalendarEvent[] = [
  {
    id: "cal-1",
    date: "2026-12-03",
    name: "Local body holiday",
    type: "Local Holiday",
    outlets: ["Outlet B"],
    impactPct: -22,
    source: "Admin demand calendar",
    notes:
      "Configured against Outlet B only. Other outlets are forecast normally. Not externally verified.",
    createdAt: "2026-11-30T10:00:00.000Z",
  },
  {
    id: "cal-2",
    date: "2026-12-04",
    name: "Corporate year-end event",
    type: "Special Local Event",
    outlets: ["Banquet"],
    impactPct: 15,
    source: "Admin demand calendar",
    notes: "Banquet event booking supplied by the sales desk.",
    createdAt: "2026-11-30T10:05:00.000Z",
  },
  {
    id: "cal-3",
    date: "2026-12-08",
    name: "Temple festival",
    type: "Festival",
    outlets: ["Outlet A"],
    impactPct: 18,
    source: "Admin demand calendar",
    notes: "Outlet A catchment festival; other outlets unchanged.",
    createdAt: "2026-11-30T10:10:00.000Z",
  },
  {
    id: "cal-4",
    date: "2026-12-25",
    name: "Christmas public holiday",
    type: "Public Holiday",
    outlets: [],
    impactPct: -10,
    source: "Admin demand calendar",
    notes: "Applied to all outlets unless a local event overrides demand.",
    createdAt: "2026-11-30T10:15:00.000Z",
  },
];

export function futureSalesDates(planDate: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(planDate, i));
}
