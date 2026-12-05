import { round2 } from "@/lib/procurement-utils";
import { getApprovedVersion, getAvailableSemiPreparedQty } from "@/lib/recipe-utils";
import type {
  DemandCalendarEvent,
  ForecastDecision,
  ForecastLine,
  MealPeriod,
  SalesRecord,
} from "@/types/sales";
import type {
  FinishedGoodsStock,
  Recipe,
  SemiPreparedBatch,
} from "@/types/recipes";

function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function unitRound(qty: number, unit: string): number {
  return unit === "NOS" ? Math.max(0, Math.round(qty)) : Math.max(0, round2(qty));
}

function average(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function stdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = average(values);
  const variance =
    values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export interface ForecastInput {
  records: SalesRecord[];
  events: DemandCalendarEvent[];
  decisions: ForecastDecision[];
  date: string;
  mealPeriod: MealPeriod;
  recipes: Recipe[];
  itemsById: Record<string, { name: string }>;
  finishedGoods: FinishedGoodsStock[];
  semiPreparedBatches: SemiPreparedBatch[];
  outlets: string[];
}

interface DraftLine extends ForecastLine {
  rawForecastQty: number;
}

/**
 * Transparent, rule-based demand forecast. This is intentionally not presented
 * as a trained model or an accuracy-validated AI service: it blends recorded
 * sales averages, the outlet's weekday pattern, a recent trend and explicitly
 * configured calendar impact.
 */
export function generateForecastLines(input: ForecastInput): ForecastLine[] {
  const previousDay = shiftDate(input.date, -1);
  const targetDow = new Date(`${input.date}T12:00:00.000Z`).getUTCDay();
  const drafts: DraftLine[] = [];

  for (const outlet of input.outlets) {
    const outletRecords = input.records.filter(
      (r) =>
        r.outlet === outlet &&
        r.mealPeriod === input.mealPeriod &&
        r.date < input.date &&
        r.date >= shiftDate(input.date, -120)
    );

    const itemIds = Array.from(new Set(outletRecords.map((r) => r.itemId)));

    for (const itemId of itemIds) {
      const recipe = input.recipes.find(
        (r) => r.outputItemId === itemId && getApprovedVersion(r)
      );
      const version = recipe ? getApprovedVersion(recipe) : undefined;
      if (!recipe || !version) continue;

      const itemRecords = outletRecords
        .filter((r) => r.itemId === itemId)
        .sort((a, b) => a.date.localeCompare(b.date));
      if (itemRecords.length === 0) continue;

      const unit = itemRecords[itemRecords.length - 1]?.unit ?? version.outputUnit;
      const last7 = itemRecords.slice(-7).map((r) => r.qty);
      const last30 = itemRecords.slice(-30).map((r) => r.qty);
      const last90 = itemRecords.slice(-90).map((r) => r.qty);
      const avg7 = average(last7);
      const avg30 = average(last30);
      const avg90 = average(last90);
      const previousDayQty =
        itemRecords.find((r) => r.date === previousDay)?.qty ?? 0;

      const sameWeekday = itemRecords
        .filter((r) => new Date(`${r.date}T12:00:00.000Z`).getUTCDay() === targetDow)
        .slice(-12)
        .map((r) => r.qty);
      const dowAvg = average(sameWeekday);
      const dayOfWeekFactor =
        sameWeekday.length >= 3 && avg90 > 0
          ? clamp(dowAvg / avg90, 0.75, 1.25)
          : 1;

      const applicableEvents = input.events.filter(
        (e) =>
          e.date === input.date &&
          (e.outlets.length === 0 || e.outlets.includes(outlet))
      );
      const eventImpactPct = clamp(
        applicableEvents.reduce((sum, e) => sum + e.impactPct, 0),
        -50,
        50
      );

      const blendedBase =
        avg7 > 0
          ? avg7 * 0.5 + avg30 * 0.3 + avg90 * 0.2
          : avg30 > 0
          ? avg30 * 0.65 + avg90 * 0.35
          : avg90;
      const rawForecastQty = unitRound(
        blendedBase * dayOfWeekFactor * (1 + eventImpactPct / 100),
        unit
      );
      if (rawForecastQty <= 0) continue;

      const trendPct = avg30 > 0 ? round2(((avg7 - avg30) / avg30) * 100) : 0;
      const cv = avg30 > 0 ? stdDev(last30) / avg30 : 1;
      const dataDays = new Set(itemRecords.map((r) => r.date)).size;
      const confidenceScore = Math.round(
        clamp(
          55 +
            Math.min(25, dataDays * 0.28) +
            (cv <= 0.12 ? 10 : cv <= 0.25 ? 5 : 0) -
            (applicableEvents.length > 0 ? 4 : 0) -
            (dataDays < 14 ? 10 : 0),
          45,
          90
        )
      );
      const confidence =
        confidenceScore >= 78 ? "High" : confidenceScore >= 62 ? "Medium" : "Low";

      const sampleData = itemRecords.some((r) => r.source === "Sample seed");
      const reasons = [
        `Recorded averages — 7d ${round2(avg7)}, 30d ${round2(avg30)}, 90d ${round2(avg90)} ${unit}.`,
        Math.abs(trendPct) >= 1
          ? `Recent trend ${trendPct > 0 ? "+" : ""}${trendPct}% (7-day average vs 30-day average).`
          : "Recent trend is stable (within ±1% of the 30-day average).",
        sameWeekday.length >= 3
          ? `${WEEKDAYS[targetDow]} pattern factor ×${round2(dayOfWeekFactor)} from ${sameWeekday.length} prior ${WEEKDAYS[targetDow]} sales.`
          : `Only ${sameWeekday.length} prior ${WEEKDAYS[targetDow]} sample(s); weekday factor not applied.`,
        applicableEvents.length > 0
          ? `Demand calendar: ${applicableEvents
              .map((e) => `${e.name} ${e.impactPct > 0 ? "+" : ""}${e.impactPct}%`)
              .join("; ")} (${applicableEvents.map((e) => e.type).join(", ")}).`
          : "No demand-calendar event applies to this outlet and date.",
        `30-day variability ${round2(cv * 100)}%; confidence ${confidenceScore}/100 based on ${dataDays} recorded sales days.`,
      ];
      if (sampleData) {
        reasons.push(
          "History includes sample seed rows. Replace them with outlet sales to make the forecast operational."
        );
      }

      drafts.push({
        id: `fc-${input.date}-${outlet}-${input.mealPeriod}-${itemId}`,
        date: input.date,
        outlet,
        mealPeriod: input.mealPeriod,
        recipeId: recipe.id,
        recipeName: recipe.name,
        outputItemId: itemId,
        itemName: input.itemsById[itemId]?.name ?? recipe.name,
        unit,
        avg7: round2(avg7),
        avg30: round2(avg30),
        avg90: round2(avg90),
        previousDayQty: round2(previousDayQty),
        historicalAverage: round2(avg30),
        trendPct,
        dayOfWeekFactor: round2(dayOfWeekFactor),
        eventImpactPct,
        eventNames: applicableEvents.map((e) => e.name),
        aiForecastQty: rawForecastQty,
        rawForecastQty,
        finishedQty: 0,
        semiPreparedQty: 0,
        suggestedProductionQty: rawForecastQty,
        approvedQty: rawForecastQty,
        adjustmentReason: "",
        decisionStatus: "Pending",
        confidence,
        confidenceScore,
        reasons,
        sampleData,
        dataDays,
      });
    }
  }

  // Allocate existing finished/semi stock once per item and meal instead of
  // subtracting the full balance from every outlet line.
  const byItem = new Map<string, DraftLine[]>();
  for (const line of drafts) {
    byItem.set(line.outputItemId, [...(byItem.get(line.outputItemId) ?? []), line]);
  }

  for (const [itemId, lines] of Array.from(byItem.entries())) {
    const finished = round2(
      input.finishedGoods.find((f) => f.itemId === itemId)?.qty ?? 0
    );
    const recipe = input.recipes.find((r) => r.outputItemId === itemId);
    const semi =
      recipe?.outputType === "Semi-Prepared"
        ? getAvailableSemiPreparedQty(input.semiPreparedBatches, itemId, input.date)
        : 0;
    const totalForecast = lines.reduce((sum, l) => sum + l.rawForecastQty, 0);
    lines.forEach((line) => {
      const share = totalForecast > 0 ? line.rawForecastQty / totalForecast : 0;
      const finishedShare = round2(finished * share);
      const semiShare = round2(semi * share);
      line.finishedQty = finishedShare;
      line.semiPreparedQty = semiShare;
      line.suggestedProductionQty = unitRound(
        Math.max(0, line.rawForecastQty - finishedShare - semiShare),
        line.unit
      );
      const decision = input.decisions.find(
        (d) =>
          d.date === input.date &&
          d.outlet === line.outlet &&
          d.mealPeriod === line.mealPeriod &&
          d.itemId === line.outputItemId
      );
      if (decision) {
        line.approvedQty = decision.approvedQty;
        line.adjustmentReason = decision.adjustmentReason;
        line.decisionStatus =
          decision.approvedQty === line.suggestedProductionQty ? "Approved" : "Adjusted";
      } else {
        line.approvedQty = line.suggestedProductionQty;
        line.decisionStatus = "Pending";
      }
      if (finishedShare + semiShare > 0) {
        line.reasons.push(
          `Available stock allocated to this line: ${finishedShare} finished + ${semiShare} semi-prepared ${line.unit}.`
        );
      }
    });
  }

  return drafts
    .map(({ rawForecastQty: _raw, ...line }) => line)
    .sort(
      (a, b) =>
        a.outlet.localeCompare(b.outlet) || a.recipeName.localeCompare(b.recipeName)
    );
}

export function confidenceBadgeClass(confidence: ForecastLine["confidence"]): string {
  switch (confidence) {
    case "High":
      return "bg-emerald-100 text-emerald-800 border-transparent";
    case "Medium":
      return "bg-amber-100 text-amber-800 border-transparent";
    case "Low":
      return "bg-red-100 text-red-800 border-transparent";
  }
}
