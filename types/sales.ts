export type MealPeriod = "Breakfast" | "Lunch" | "Dinner";

export const MEAL_PERIODS: MealPeriod[] = ["Breakfast", "Lunch", "Dinner"];

export type SalesEntrySource = "POS export" | "Outlet report" | "Manual entry" | "Sample seed";

export interface SalesRecord {
  id: string;
  date: string; // YYYY-MM-DD
  outlet: string;
  mealPeriod: MealPeriod;
  itemId: string; // Recipe output / catalogue item actually sold
  qty: number;
  unit: string;
  source: SalesEntrySource;
  createdAt: string;
}

export type DemandEventType =
  | "Public Holiday"
  | "Local Holiday"
  | "Festival"
  | "Seasonal"
  | "Special Local Event";

export interface DemandCalendarEvent {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  type: DemandEventType;
  /** Empty means all outlets; otherwise only these outlets are affected. */
  outlets: string[];
  /** Negative reduces demand, positive increases it. */
  impactPct: number;
  source: string;
  notes?: string;
  createdAt: string;
}

export interface ForecastDecision {
  id: string;
  date: string;
  outlet: string;
  mealPeriod: MealPeriod;
  itemId: string;
  approvedQty: number;
  adjustmentReason: string;
  decidedBy: string;
  decidedAt: string;
}

export type ForecastConfidence = "High" | "Medium" | "Low";

export interface ForecastLine {
  id: string;
  date: string;
  outlet: string;
  mealPeriod: MealPeriod;
  recipeId: string;
  recipeName: string;
  outputItemId: string;
  itemName: string;
  unit: string;
  avg7: number;
  avg30: number;
  avg90: number;
  previousDayQty: number;
  historicalAverage: number;
  trendPct: number;
  dayOfWeekFactor: number;
  eventImpactPct: number;
  eventNames: string[];
  aiForecastQty: number;
  finishedQty: number;
  semiPreparedQty: number;
  suggestedProductionQty: number;
  approvedQty: number;
  adjustmentReason: string;
  decisionStatus: "Pending" | "Approved" | "Adjusted";
  confidence: ForecastConfidence;
  confidenceScore: number;
  reasons: string[];
  sampleData: boolean;
  dataDays: number;
}

export interface ForecastPlanLineInput {
  outlet: string;
  outputItemId: string;
  itemName: string;
  qty: number;
  unit: string;
  recipeId?: string;
  historicalAverage?: number;
  forecastQty: number;
  adminReason?: string;
}
