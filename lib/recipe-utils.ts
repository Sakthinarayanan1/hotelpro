import { round2 } from "@/lib/procurement-utils";
import type {
  ProductionBatch,
  ProductionBatchStatus,
  Recipe,
  RecipeIngredient,
  RecipeStatus,
  RecipeVersion,
  ScaleUpTrial,
  SemiPreparedBatch,
  SemiPreparedStatus,
} from "@/types/recipes";

export interface RecipeCostBreakdown {
  ingredientCost: number;
  otherCost: number;
  totalStandardCost: number;
  costPerOutputUnit: number;
  effectiveOutputQty: number;
  totalLabourMinutes: number;
  labourCost: number;
}

export function computeIngredientLineCost(ing: RecipeIngredient): number {
  const lossMultiplier = 1 + (ing.lossPct || 0) / 100;
  return round2(ing.standardQty * lossMultiplier * ing.unitCost);
}

export function computeRecipeCost(version: RecipeVersion): RecipeCostBreakdown {
  const ingredientCost = round2(
    version.ingredients.reduce((sum, ing) => sum + computeIngredientLineCost(ing), 0)
  );
  const otherCost = round2(
    version.otherCosts.reduce((sum, c) => sum + c.amount, 0)
  );
  const labourCost = round2(
    version.otherCosts
      .filter((c) => c.category === "Labour")
      .reduce((sum, c) => sum + c.amount, 0)
  );
  const totalLabourMinutes = version.otherCosts.reduce(
    (sum, c) => sum + (c.labourMinutes || 0),
    0
  );
  const totalStandardCost = round2(ingredientCost + otherCost);
  const effectiveOutputQty =
    version.outputQty > 0
      ? round2(version.outputQty * ((version.expectedYieldPct || 100) / 100))
      : 1;
  const costPerOutputUnit =
    effectiveOutputQty > 0 ? round2(totalStandardCost / effectiveOutputQty) : 0;

  return {
    ingredientCost,
    otherCost,
    totalStandardCost,
    costPerOutputUnit,
    effectiveOutputQty,
    totalLabourMinutes,
    labourCost,
  };
}

export function scaleIngredientQty(
  ing: RecipeIngredient,
  batchRatio: number
): number {
  if (ing.scalingRule === "Fixed") return round2(ing.standardQty);
  return round2(ing.standardQty * batchRatio);
}

export function getActiveVersion(recipe: Recipe): RecipeVersion {
  return (
    recipe.versions.find((v) => v.id === recipe.activeVersionId) ??
    recipe.versions[recipe.versions.length - 1]
  );
}

export function getApprovedVersion(recipe: Recipe): RecipeVersion | undefined {
  const approved = recipe.versions
    .filter((v) => v.status === "Approved")
    .sort((a, b) => b.versionNumber - a.versionNumber);
  return approved[0];
}

/**
 * Promotion rule: A recipe version can become Approved only after
 * three consecutive passing full-size batches.
 */
export function countConsecutivePassingFullTrials(
  trials: ScaleUpTrial[],
  versionId: string
): number {
  const fullSize = trials
    .filter((t) => t.versionId === versionId && t.trialSize === "Full-Size Batch")
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));

  let streak = 0;
  for (let i = fullSize.length - 1; i >= 0; i--) {
    if (fullSize[i].passed) streak++;
    else break;
  }
  return streak;
}

export function canPromoteToApproved(
  trials: ScaleUpTrial[],
  versionId: string
): boolean {
  return countConsecutivePassingFullTrials(trials, versionId) >= 3;
}

export function isRecipeCompleteForTrial(version: RecipeVersion): {
  ok: boolean;
  reason?: string;
} {
  if (version.outputQty <= 0) {
    return { ok: false, reason: "Output quantity must be greater than zero." };
  }
  if (version.ingredients.length === 0) {
    return { ok: false, reason: "Add at least one ingredient line before submitting." };
  }
  if (version.sopSteps.length === 0) {
    return { ok: false, reason: "Add at least one SOP step before submitting." };
  }
  return { ok: true };
}

export function getSemiPreparedStatus(
  batch: SemiPreparedBatch,
  todayStr = "2026-12-02"
): SemiPreparedStatus {
  const remaining = round2(batch.preparedQty - batch.consumedQty);
  if (remaining <= 0.001) return "Fully Consumed";
  if (batch.expiryDate < todayStr) return "Expired";
  const expTime = new Date(batch.expiryDate).getTime();
  const nowTime = new Date(todayStr).getTime();
  const diffHours = (expTime - nowTime) / (1000 * 60 * 60);
  if (diffHours <= 24) return "Near Expiry";
  return "Fresh";
}

export function getAvailableSemiPreparedQty(
  batches: SemiPreparedBatch[],
  itemId: string,
  todayStr = "2026-12-02"
): number {
  return round2(
    batches
      .filter((b) => {
        if (b.itemId !== itemId) return false;
        const st = getSemiPreparedStatus(b, todayStr);
        return st === "Fresh" || st === "Near Expiry";
      })
      .reduce((sum, b) => sum + Math.max(0, b.preparedQty - b.consumedQty), 0)
  );
}

export interface BatchVarianceBreakdown {
  priceVariance: number;
  quantityVariance: number;
  yieldVariancePct: number;
  labourVarianceCost: number;
  labourVarianceMinutes: number;
  totalCostVariance: number;
  expectedOutputQty: number;
}

export function computeBatchVariance(
  batch: ProductionBatch,
  version: RecipeVersion | undefined
): BatchVarianceBreakdown {
  let priceVariance = 0;
  let quantityVariance = 0;

  for (const u of batch.ingredientUsages) {
    priceVariance += (u.actualUnitCost - u.unitCost) * u.actualQty;
    quantityVariance += (u.actualQty - u.standardQty) * u.unitCost;
  }

  const expectedYieldPct = version?.expectedYieldPct ?? 100;
  const expectedOutputQty = round2(batch.plannedQty * (expectedYieldPct / 100));
  const actualYieldPct =
    batch.plannedQty > 0 ? round2((batch.actualOutputQty / batch.plannedQty) * 100) : 0;
  const yieldVariancePct = round2(actualYieldPct - expectedYieldPct);

  const stdLabourMinutes = version
    ? version.otherCosts.reduce((s, c) => s + (c.labourMinutes || 0), 0) *
      (version.outputQty > 0 ? batch.plannedQty / version.outputQty : 1)
    : 0;
  const labourVarianceMinutes = Math.round(batch.actualLabourMinutes - stdLabourMinutes);
  // Assume ₹4/min standard kitchen labour rate for variance calculation
  const labourVarianceCost = round2(labourVarianceMinutes * 4);

  return {
    priceVariance: round2(priceVariance),
    quantityVariance: round2(quantityVariance),
    yieldVariancePct,
    labourVarianceCost,
    labourVarianceMinutes,
    totalCostVariance: round2(batch.actualCost - batch.standardCost),
    expectedOutputQty,
  };
}

export function recipeStatusBadgeClass(status: RecipeStatus): string {
  switch (status) {
    case "Approved":
      return "bg-emerald-100 text-emerald-800 border-transparent";
    case "Trial":
      return "bg-amber-100 text-amber-800 border-transparent";
    case "Draft":
      return "bg-blue-100 text-blue-800 border-transparent";
    case "Retired":
      return "bg-slate-200 text-slate-700 border-transparent";
  }
}

export function batchStatusBadgeClass(status: ProductionBatchStatus): string {
  switch (status) {
    case "Planned":
      return "bg-slate-100 text-slate-700 border-transparent";
    case "Ready":
      return "bg-blue-100 text-blue-800 border-transparent";
    case "In Progress":
      return "bg-indigo-100 text-indigo-800 border-transparent";
    case "On Hold":
      return "bg-orange-100 text-orange-900 border-transparent";
    case "Awaiting Quality Check":
      return "bg-amber-100 text-amber-800 border-transparent";
    case "Passed":
    case "Completed":
      return "bg-emerald-100 text-emerald-800 border-transparent";
    case "Adjustment Required":
      return "bg-orange-100 text-orange-800 border-transparent";
    case "Rejected":
      return "bg-red-100 text-red-800 border-transparent";
  }
}

export function semiPreparedBadgeClass(status: SemiPreparedStatus): string {
  switch (status) {
    case "Fresh":
      return "bg-emerald-100 text-emerald-800 border-transparent";
    case "Near Expiry":
      return "bg-amber-100 text-amber-800 border-transparent";
    case "Expired":
      return "bg-red-100 text-red-800 border-transparent";
    case "Fully Consumed":
      return "bg-slate-200 text-slate-600 border-transparent";
  }
}
