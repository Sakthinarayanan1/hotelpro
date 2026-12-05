"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { useStockStore } from "@/store/useStockStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useProcurementStore } from "@/store/useProcurementStore";
import { ROLE_LABELS } from "@/lib/permissions";
import { round2 } from "@/lib/procurement-utils";
import {
  canPromoteToApproved,
  computeRecipeCost,
  getActiveVersion,
  getApprovedVersion,
  getAvailableSemiPreparedQty,
  getSemiPreparedStatus,
  isRecipeCompleteForTrial,
  scaleIngredientQty,
} from "@/lib/recipe-utils";
import {
  initialBatches,
  initialOutletDemands,
  initialRecipes,
  initialSemiPreparedBatches,
  initialTrials,
} from "@/lib/recipe-mock-data";
import type { UserRole } from "@/types";
import type { ForecastPlanLineInput, MealPeriod } from "@/types/sales";
import type { LedgerEntry, StockItem, StockOutlet } from "@/types/stock";
import type {
  FinishedGoodsStock,
  OutletDemand,
  ProductionBatch,
  ProductionMaterialRequest,
  ProductionPlan,
  ProductionPlanIngredient,
  ProductionPlanOutputLine,
  ProductionSourceType,
  QualityInspection,
  Recipe,
  RecipeOutputType,
  RecipeOutputUnit,
  RecipeVersion,
  ScaleUpTrial,
  SemiPreparedBatch,
  TrialSize,
} from "@/types/recipes";

export interface RecipeActionResult {
  ok: boolean;
  error?: string;
  id?: string;
  code?: string;
}

export interface SaveRecipeInput {
  recipeId?: string; // omit for new recipe
  name: string;
  category: string;
  outputItemId: string;
  outputType: RecipeOutputType;
  versionData: Omit<
    RecipeVersion,
    "id" | "recipeId" | "versionNumber" | "status" | "createdBy" | "createdAt" | "updatedAt"
  >;
  targetStatus: "Draft" | "Trial";
  createNewVersion?: boolean;
}

export interface SpecialOrderRef {
  orderId: string;
  orderNumber: string;
  outlet: string;
  requiredBy: string;
  items: { itemId: string; qty: number; unit: string; mealPeriod?: MealPeriod }[];
}

export interface CreateProductionPlanInput {
  planDate: string;
  sourceType: ProductionSourceType;
  mealPeriod?: MealPeriod;
  orderRefs?: SpecialOrderRef[];
  /** Approved forecast lines. When present these replace manual outlet demand. */
  dailyLines?: ForecastPlanLineInput[];
}

interface RecipeState {
  recipes: Recipe[];
  trials: ScaleUpTrial[];
  outletDemands: OutletDemand[];
  batches: ProductionBatch[];
  semiPreparedBatches: SemiPreparedBatch[];
  productionPlans: ProductionPlan[];
  finishedGoods: FinishedGoodsStock[];
  materialRequests: ProductionMaterialRequest[];

  saveRecipe: (input: SaveRecipeInput, role: UserRole) => RecipeActionResult;
  duplicateRecipe: (recipeId: string, role: UserRole) => RecipeActionResult;
  retireRecipe: (recipeId: string) => RecipeActionResult;

  recordTrial: (
    input: {
      recipeId: string;
      versionId: string;
      trialSize: TrialSize;
      trialQty: number;
      actualYieldPct: number;
      actualCost: number;
      timeTakenMinutes: number;
      qualityScoreAvg: number;
      passed: boolean;
      remarks: string;
    },
    role: UserRole
  ) => RecipeActionResult;

  toggleTrialPass: (trialId: string) => void;
  promoteVersionToApproved: (
    recipeId: string,
    versionId: string,
    role: UserRole
  ) => RecipeActionResult;

  addOutletDemand: (input: Omit<OutletDemand, "id">) => void;
  upsertOutletDemand: (input: Omit<OutletDemand, "id">) => void;

  createProductionPlan: (
    input: CreateProductionPlanInput,
    role: UserRole
  ) => RecipeActionResult;

  verifyProductionPlanStock: (
    planId: string,
    notes: string,
    role: UserRole
  ) => RecipeActionResult;

  allocatePlanIngredient: (
    planId: string,
    ingredientId: string,
    role: UserRole
  ) => RecipeActionResult;

  createPlanPurchaseRequest: (
    planId: string,
    role: UserRole,
    lines?: { itemId: string; qty: number }[]
  ) => RecipeActionResult;

  createBatchesFromPlan: (
    planId: string,
    role: UserRole
  ) => RecipeActionResult;

  assignBatchChef: (batchId: string, chefName: string) => RecipeActionResult;
  verifyBatchIngredients: (batchId: string, role: UserRole) => RecipeActionResult;
  holdProductionBatch: (
    batchId: string,
    reason: string,
    role: UserRole
  ) => RecipeActionResult;
  resumeProductionBatch: (batchId: string, role: UserRole) => RecipeActionResult;
  toggleBatchSopStep: (batchId: string, stepId: string) => void;
  distributeBatch: (
    batchId: string,
    input: { outlet: string; qty: number; receivedQty: number; notes?: string },
    role: UserRole
  ) => RecipeActionResult;

  raiseProductionMaterialRequest: (
    input: {
      batchId: string;
      itemId: string;
      requiredQty: number;
      availableQty: number;
      reason: string;
    },
    role: UserRole
  ) => RecipeActionResult;

  resolveProductionMaterialRequest: (
    requestId: string,
    action: "issue" | "transfer" | "purchase" | "fulfill_purchase",
    options: { sourceOutlet?: StockOutlet; notes?: string },
    role: UserRole
  ) => RecipeActionResult;

  createProductionBatch: (
    input: {
      recipeId: string;
      outlet: string;
      plannedDate: string;
      plannedQty: number;
    },
    role: UserRole
  ) => RecipeActionResult;

  startProductionBatch: (
    batchId: string,
    role: UserRole
  ) => RecipeActionResult;

  updateBatchExecution: (
    batchId: string,
    patch: Partial<
      Pick<
        ProductionBatch,
        "ingredientUsages" | "sopProgress" | "actualLabourMinutes" | "wastages"
      >
    >
  ) => void;

  submitBatchForQualityCheck: (
    batchId: string,
    actualOutputQty: number,
    actualLabourMinutes: number
  ) => RecipeActionResult;

  inspectBatch: (
    batchId: string,
    input: Omit<QualityInspection, "id" | "batchId" | "inspectedBy" | "inspectedAt">,
    role: UserRole
  ) => RecipeActionResult;

  consumeSemiPreparedBatch: (
    semiPreparedId: string,
    qty: number,
    batchNumberUsedIn: string,
    role: UserRole
  ) => RecipeActionResult;

  resetDemoData: () => void;
}

function ensureProductionStockItem(
  itemId: string,
  date: string,
  baseStock?: number
): StockItem {
  const stockState = useStockStore.getState();
  const existing = stockState.getStockItem(itemId);
  if (existing) return existing;
  const cat = useCatalogueStore.getState().itemsById[itemId];
  const created: StockItem = {
    itemId,
    storeStock: Math.max(0, baseStock ?? cat?.stock ?? 0),
    outletStock: { "Main Store": 0, "Outlet A": 0, "Outlet B": 0 },
    avgCost: cat?.avgCost ?? cat?.lastCost ?? 10,
    reorderLevel: 0,
    dailyConsumption: 0,
    lastPurchaseDate: "",
    lastIssueDate: "",
    lastMovementDate: date,
    isReusable: false,
  };
  useStockStore.setState((prev) => ({ stockItems: [...prev.stockItems, created] }));
  return created;
}

function buildProductionBatch(
  recipe: Recipe,
  approved: RecipeVersion,
  plannedQty: number,
  outlet: string,
  plannedDate: string,
  batchNumber: string,
  role: UserRole,
  extra: Partial<ProductionBatch> = {}
): ProductionBatch {
  const batchRatio = approved.outputQty > 0 ? plannedQty / approved.outputQty : 1;
  const standardCost = round2(computeRecipeCost(approved).totalStandardCost * batchRatio);

  const usages = approved.ingredients.map((ing) => {
    const qty = scaleIngredientQty(ing, batchRatio);
    return {
      ingredientId: ing.id,
      itemId: ing.itemId,
      standardQty: qty,
      actualQty: qty,
      unit: ing.unit,
      unitCost: ing.unitCost,
      actualUnitCost: ing.unitCost,
      isSemiPrepared: ing.isSemiPrepared,
    };
  });

  return {
    id: `bch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    batchNumber,
    recipeId: recipe.id,
    versionId: approved.id,
    versionNumber: approved.versionNumber,
    outlet,
    plannedDate,
    plannedQty,
    actualOutputQty: 0,
    outputUnit: approved.outputUnit,
    status: "Ready",
    ingredientUsages: usages,
    wastages: [],
    sopProgress: {
      currentStep: 0,
      completedStepIds: [],
      temperatures: {},
      offlineMode: false,
    },
    staffName: ROLE_LABELS[role],
    actualLabourMinutes: 0,
    standardCost,
    actualCost: standardCost,
    inspections: [],
    stockIssued: false,
    stockPosted: false,
    ingredientsVerified: false,
    issuedMaterials: [],
    distributions: [],
    createdAt: new Date().toISOString(),
    ...extra,
  };
}

function nextSeqCode(prefix: string, codes: string[]): string {
  let max = 0;
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`^${escaped}(\\d+)$`);
  for (const c of codes) {
    const m = c.match(re);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > max) max = n;
    }
  }
  return `${prefix}${String(max + 1).padStart(4, "0")}`;
}

export const useRecipeStore = create<RecipeState>()(
  persist(
    (set, get) => ({
      recipes: initialRecipes,
      trials: initialTrials,
      outletDemands: initialOutletDemands,
      batches: initialBatches,
      semiPreparedBatches: initialSemiPreparedBatches,
      productionPlans: [],
      finishedGoods: [],
      materialRequests: [],

      saveRecipe: (input, role) => {
        if (!input.name.trim()) {
          return { ok: false, error: "Recipe name is required." };
        }
        if (!input.outputItemId) {
          return { ok: false, error: "Output Catalogue item is required." };
        }
        const now = new Date().toISOString();
        const actor = ROLE_LABELS[role];

        if (input.targetStatus === "Trial") {
          const check = isRecipeCompleteForTrial({
            ...input.versionData,
            id: "tmp",
            recipeId: "tmp",
            versionNumber: 1,
            status: "Trial",
            createdBy: actor,
            createdAt: now,
            updatedAt: now,
          });
          if (!check.ok) return { ok: false, error: check.reason };
        }

        // Creating a brand-new recipe
        if (!input.recipeId) {
          const code = nextSeqCode(
            "RCP-",
            get().recipes.map((r) => r.code)
          );
          const recipeId = `rcp-${Date.now()}`;
          const versionId = `${recipeId}-v1`;
          const newVersion: RecipeVersion = {
            ...input.versionData,
            id: versionId,
            recipeId,
            versionNumber: 1,
            status: input.targetStatus,
            createdBy: actor,
            createdAt: now,
            updatedAt: now,
          };
          const newRecipe: Recipe = {
            id: recipeId,
            code,
            name: input.name.trim(),
            category: input.category,
            outputItemId: input.outputItemId,
            outputType: input.outputType,
            owner: actor,
            activeVersionId: versionId,
            versions: [newVersion],
            updatedAt: now,
          };
          set((s) => ({ recipes: [newRecipe, ...s.recipes] }));
          return { ok: true, id: recipeId, code };
        }

        // Editing an existing recipe
        const existing = get().recipes.find((r) => r.id === input.recipeId);
        if (!existing) return { ok: false, error: "Recipe not found." };
        const activeVer = getActiveVersion(existing);

        // Rule: Editing an Approved recipe MUST create a new Draft version (never overwrite Approved!)
        const mustBranchNewVersion =
          Boolean(input.createNewVersion) || activeVer.status === "Approved";

        if (mustBranchNewVersion) {
          const nextNum =
            Math.max(...existing.versions.map((v) => v.versionNumber)) + 1;
          const nextVerId = `${existing.id}-v${nextNum}-${Date.now().toString().slice(-4)}`;
          const newVersion: RecipeVersion = {
            ...input.versionData,
            id: nextVerId,
            recipeId: existing.id,
            versionNumber: nextNum,
            status: input.targetStatus,
            approvedBy: undefined,
            approvedAt: undefined,
            createdBy: actor,
            createdAt: now,
            updatedAt: now,
          };
          set((s) => ({
            recipes: s.recipes.map((r) =>
              r.id === existing.id
                ? {
                    ...r,
                    name: input.name.trim(),
                    category: input.category,
                    outputItemId: input.outputItemId,
                    outputType: input.outputType,
                    activeVersionId: nextVerId,
                    versions: [...r.versions, newVersion],
                    updatedAt: now,
                  }
                : r
            ),
          }));
          return { ok: true, id: existing.id, code: existing.code };
        }

        // Update current Draft/Trial version in place
        set((s) => ({
          recipes: s.recipes.map((r) =>
            r.id === existing.id
              ? {
                  ...r,
                  name: input.name.trim(),
                  category: input.category,
                  outputItemId: input.outputItemId,
                  outputType: input.outputType,
                  updatedAt: now,
                  versions: r.versions.map((v) =>
                    v.id === activeVer.id
                      ? {
                          ...v,
                          ...input.versionData,
                          status: input.targetStatus,
                          updatedAt: now,
                        }
                      : v
                  ),
                }
              : r
          ),
        }));
        return { ok: true, id: existing.id, code: existing.code };
      },

      duplicateRecipe: (recipeId, role) => {
        const src = get().recipes.find((r) => r.id === recipeId);
        if (!src) return { ok: false, error: "Recipe not found." };
        const srcVer = getActiveVersion(src);
        const now = new Date().toISOString();
        const code = nextSeqCode(
          "RCP-",
          get().recipes.map((r) => r.code)
        );
        const newId = `rcp-${Date.now()}`;
        const newVerId = `${newId}-v1`;
        const copy: Recipe = {
          ...src,
          id: newId,
          code,
          name: `${src.name} (Copy)`,
          owner: ROLE_LABELS[role],
          activeVersionId: newVerId,
          updatedAt: now,
          versions: [
            {
              ...srcVer,
              id: newVerId,
              recipeId: newId,
              versionNumber: 1,
              status: "Draft",
              approvedBy: undefined,
              approvedAt: undefined,
              createdBy: ROLE_LABELS[role],
              createdAt: now,
              updatedAt: now,
            },
          ],
        };
        set((s) => ({ recipes: [copy, ...s.recipes] }));
        return { ok: true, id: newId, code };
      },

      retireRecipe: (recipeId) => {
        const existing = get().recipes.find((r) => r.id === recipeId);
        if (!existing) return { ok: false, error: "Recipe not found." };
        const now = new Date().toISOString();
        set((s) => ({
          recipes: s.recipes.map((r) =>
            r.id === recipeId
              ? {
                  ...r,
                  updatedAt: now,
                  versions: r.versions.map((v) =>
                    v.id === r.activeVersionId ? { ...v, status: "Retired", updatedAt: now } : v
                  ),
                }
              : r
          ),
        }));
        return { ok: true };
      },

      recordTrial: (input, role) => {
        const recipe = get().recipes.find((r) => r.id === input.recipeId);
        const version = recipe?.versions.find((v) => v.id === input.versionId);
        if (!recipe || !version) return { ok: false, error: "Recipe version not found." };
        if (input.trialQty <= 0) return { ok: false, error: "Trial quantity must be > 0." };

        const trialCode = nextSeqCode(
          "TRL-",
          get().trials.map((t) => t.trialCode)
        );
        const newTrial: ScaleUpTrial = {
          id: `trl-${Date.now()}`,
          recipeId: recipe.id,
          versionId: version.id,
          versionNumber: version.versionNumber,
          trialCode,
          trialSize: input.trialSize,
          trialQty: input.trialQty,
          outputUnit: version.outputUnit,
          expectedYieldPct: version.expectedYieldPct,
          actualYieldPct: input.actualYieldPct,
          actualCost: input.actualCost,
          timeTakenMinutes: input.timeTakenMinutes,
          qualityScoreAvg: input.qualityScoreAvg,
          passed: input.passed,
          remarks: input.remarks.trim(),
          recordedBy: ROLE_LABELS[role],
          recordedAt: new Date().toISOString(),
        };

        set((s) => ({ trials: [newTrial, ...s.trials] }));
        return { ok: true, id: newTrial.id, code: trialCode };
      },

      toggleTrialPass: (trialId) => {
        set((s) => ({
          trials: s.trials.map((t) =>
            t.id === trialId ? { ...t, passed: !t.passed } : t
          ),
        }));
      },

      promoteVersionToApproved: (recipeId, versionId, role) => {
        const recipe = get().recipes.find((r) => r.id === recipeId);
        const version = recipe?.versions.find((v) => v.id === versionId);
        if (!recipe || !version) return { ok: false, error: "Recipe version not found." };

        if (!canPromoteToApproved(get().trials, versionId)) {
          return {
            ok: false,
            error:
              "Promotion blocked: requires 3 consecutive passing Full-Size Batch trials.",
          };
        }

        const now = new Date().toISOString();
        set((s) => ({
          recipes: s.recipes.map((r) =>
            r.id === recipeId
              ? {
                  ...r,
                  activeVersionId: versionId,
                  updatedAt: now,
                  versions: r.versions.map((v) =>
                    v.id === versionId
                      ? {
                          ...v,
                          status: "Approved",
                          approvedBy: ROLE_LABELS[role],
                          approvedAt: now,
                          updatedAt: now,
                        }
                      : v.status === "Approved"
                      ? { ...v, status: "Retired", updatedAt: now }
                      : v
                  ),
                }
              : r
          ),
        }));
        return { ok: true, code: recipe.code };
      },

      addOutletDemand: (input) => {
        set((s) => ({
          outletDemands: [{ ...input, id: `dem-${Date.now()}` }, ...s.outletDemands],
        }));
      },

      upsertOutletDemand: (input) => {
        if (input.requestedQty <= 0) return;
        const date = input.date;
        const existing = get().outletDemands.find(
          (d) =>
            d.date === date &&
            d.outlet === input.outlet &&
            d.outputItemId === input.outputItemId
        );
        if (existing) {
          set((s) => ({
            outletDemands: s.outletDemands.map((d) =>
              d.id === existing.id ? { ...d, ...input, id: d.id } : d
            ),
          }));
          return;
        }
        set((s) => ({
          outletDemands: [
            { ...input, id: `dem-${Date.now()}` },
            ...s.outletDemands,
          ],
        }));
      },

      createProductionPlan: (input, role) => {
        if (!input.planDate) {
          return { ok: false, error: "Production date is required." };
        }

        const groups = new Map<
          string,
          {
            outputItemId: string;
            unit: string;
            demandQty: number;
            outlets: Map<string, number>;
            orderRefs: string[];
            requiredBy?: string;
          }
        >();
        const sourceRefIds: string[] = [];
        const sourceRefLabels: string[] = [];
        let requiredBy: string | undefined;

        const isDaily =
          input.sourceType === "DAILY_PRODUCTION" || input.sourceType === "Daily Demand";

        if (isDaily) {
          if (input.dailyLines && input.dailyLines.length > 0) {
            for (const d of input.dailyLines) {
              if (d.qty <= 0) continue;
              const g = groups.get(d.outputItemId) ?? {
                outputItemId: d.outputItemId,
                unit: d.unit,
                demandQty: 0,
                outlets: new Map<string, number>(),
                orderRefs: [],
              };
              g.demandQty = round2(g.demandQty + d.qty);
              g.outlets.set(
                d.outlet,
                round2((g.outlets.get(d.outlet) ?? 0) + d.qty)
              );
              groups.set(d.outputItemId, g);
            }
            if (groups.size === 0) {
              return {
                ok: false,
                error: "No approved forecast quantities to plan.",
              };
            }
            sourceRefIds.push(
              `DAILY-${input.planDate}-${input.mealPeriod ?? "ALL"}`
            );
            sourceRefLabels.push(
              ...Array.from(new Set(input.dailyLines.map((d) => d.outlet)))
            );
          } else {
            const dayDemands = get().outletDemands.filter(
              (d) => d.date === input.planDate
            );
            if (dayDemands.length === 0) {
              return {
                ok: false,
                error: `No approved forecast or outlet demand exists for ${input.planDate}.`,
              };
            }
            for (const d of dayDemands) {
              const g = groups.get(d.outputItemId) ?? {
                outputItemId: d.outputItemId,
                unit: d.unit,
                demandQty: 0,
                outlets: new Map<string, number>(),
                orderRefs: [],
              };
              g.demandQty = round2(g.demandQty + d.requestedQty);
              g.outlets.set(
                d.outlet,
                round2((g.outlets.get(d.outlet) ?? 0) + d.requestedQty)
              );
              groups.set(d.outputItemId, g);
            }
            sourceRefIds.push(`DAILY-${input.planDate}`);
            sourceRefLabels.push(
              ...Array.from(new Set(dayDemands.map((d) => d.outlet)))
            );
          }
        } else {
          const refs = input.orderRefs ?? [];
          if (refs.length === 0) {
            return { ok: false, error: "Select at least one approved order." };
          }
          for (const ref of refs) {
            sourceRefIds.push(ref.orderId);
            sourceRefLabels.push(ref.orderNumber);
            if (!requiredBy || ref.requiredBy < requiredBy) requiredBy = ref.requiredBy;
            for (const item of ref.items) {
              if (
                input.mealPeriod &&
                item.mealPeriod &&
                item.mealPeriod !== input.mealPeriod
              ) {
                continue;
              }
              const g = groups.get(item.itemId) ?? {
                outputItemId: item.itemId,
                unit: item.unit,
                demandQty: 0,
                outlets: new Map<string, number>(),
                orderRefs: [],
                requiredBy: ref.requiredBy,
              };
              g.demandQty = round2(g.demandQty + item.qty);
              g.outlets.set(
                ref.outlet,
                round2((g.outlets.get(ref.outlet) ?? 0) + item.qty)
              );
              if (!g.orderRefs.includes(ref.orderNumber)) {
                g.orderRefs.push(ref.orderNumber);
              }
              groups.set(item.itemId, g);
            }
          }
          if (groups.size === 0) {
            return {
              ok: false,
              error: `No ${input.mealPeriod ?? "event"} items found on the selected order(s).`,
            };
          }
        }

        const duplicate = get().productionPlans.find(
          (p) =>
            p.planDate === input.planDate &&
            p.sourceType === input.sourceType &&
            p.mealPeriod === input.mealPeriod &&
            p.sourceRefIds.some((id) => sourceRefIds.includes(id))
        );
        if (duplicate) {
          return {
            ok: false,
            error: `Production plan ${duplicate.planNumber} already exists for this ${input.sourceType.toLowerCase()} demand.`,
          };
        }

        const recipes = get().recipes;
        const itemsById = useCatalogueStore.getState().itemsById;
        const finishedGoods = get().finishedGoods;
        const semiBatches = get().semiPreparedBatches;
        const outputLines: ProductionPlanOutputLine[] = [];

        for (const g of Array.from(groups.values())) {
          const recipe = recipes.find((r) => r.outputItemId === g.outputItemId);
          const approved = recipe ? getApprovedVersion(recipe) : undefined;
          // Forecast lines already contain the net production quantity after
          // finished/semi stock was considered, so do not subtract it again.
          const forecastBased = Boolean(input.dailyLines && input.dailyLines.length > 0);
          const availableFinishedQty = forecastBased
            ? 0
            : round2(finishedGoods.find((f) => f.itemId === g.outputItemId)?.qty ?? 0);
          const availableSemiPreparedQty = forecastBased
            ? 0
            : recipe?.outputType === "Semi-Prepared"
            ? getAvailableSemiPreparedQty(semiBatches, g.outputItemId)
            : 0;
          const netQty = forecastBased
            ? g.demandQty
            : Math.max(
                0,
                round2(
                  g.demandQty - (availableFinishedQty + availableSemiPreparedQty)
                )
              );
          const forecastMeta = (input.dailyLines ?? []).filter(
            (l) => l.outputItemId === g.outputItemId
          );
          const metaQty = forecastMeta.reduce((sum, l) => sum + l.qty, 0);
          const historicalAverage =
            metaQty > 0
              ? round2(
                  forecastMeta.reduce(
                    (sum, l) => sum + (l.historicalAverage ?? 0) * l.qty,
                    0
                  ) / metaQty
                )
              : undefined;
          const aiForecastQty = forecastMeta.length
            ? round2(forecastMeta.reduce((sum, l) => sum + l.forecastQty, 0))
            : undefined;
          const adminAdjustmentReason = Array.from(
            new Set(
              forecastMeta
                .map((l) => l.adminReason?.trim())
                .filter((r): r is string => Boolean(r))
            )
          ).join(" | ");
          outputLines.push({
            id: `pol-${Date.now()}-${outputLines.length}`,
            recipeId: recipe?.id,
            outputItemId: g.outputItemId,
            itemName: itemsById[g.outputItemId]?.name ?? recipe?.name ?? g.outputItemId,
            recipeName: recipe?.name,
            unit: approved?.outputUnit ?? (g.unit as RecipeOutputUnit),
            demandQty: g.demandQty,
            availableFinishedQty,
            availableSemiPreparedQty,
            netQty,
            outlets: Array.from(g.outlets.keys()).map((outlet) => ({
              outlet,
              qty: g.outlets.get(outlet) ?? 0,
            })),
            orderRefs: g.orderRefs,
            mealPeriod: input.mealPeriod,
            historicalAverage,
            aiForecastQty,
            adminAdjustmentReason: adminAdjustmentReason || undefined,
            recipeMissing: !approved,
            recipeCode: recipe?.code,
            recipeVersion: approved?.versionNumber,
          });
        }

        const ingredientMap = new Map<string, ProductionPlanIngredient>();
        for (const line of outputLines) {
          const recipe = recipes.find((r) => r.id === line.recipeId);
          const approved = recipe ? getApprovedVersion(recipe) : undefined;
          if (!approved || line.netQty <= 0) continue;
          const effectiveOutput =
            approved.outputQty * ((approved.expectedYieldPct || 100) / 100);
          const ratio = effectiveOutput > 0 ? line.netQty / effectiveOutput : 1;
          for (const ing of approved.ingredients) {
            const qty = scaleIngredientQty(ing, ratio);
            const cur =
              ingredientMap.get(ing.itemId) ??
              ({
                id: `pri-${Date.now()}-${ingredientMap.size}`,
                itemId: ing.itemId,
                requiredQty: 0,
                availableQty: 0,
                allocatedQty: 0,
                shortageQty: 0,
                unit: ing.unit,
                isSemiPrepared: Boolean(ing.isSemiPrepared),
                usedBy: [],
                verified: false,
              } as ProductionPlanIngredient);
            cur.requiredQty = round2(cur.requiredQty + qty);
            if (!cur.usedBy.includes(line.itemName)) cur.usedBy.push(line.itemName);
            ingredientMap.set(ing.itemId, cur);
          }
        }

        const now = new Date().toISOString();
        const planNumber = nextSeqCode(
          "PPN-",
          get().productionPlans.map((p) => p.planNumber)
        );
        const planId = `ppn-${Date.now()}`;
        const plan: ProductionPlan = {
          id: planId,
          planNumber,
          planDate: input.planDate,
          sourceType: input.sourceType,
          mealPeriod: input.mealPeriod,
          forecastGeneratedAt: input.dailyLines ? now : undefined,
          sourceRefIds,
          sourceRefLabels,
          requiredBy,
          status: "Pending Stock Verification",
          outputLines,
          ingredients: Array.from(ingredientMap.values()),
          createdBy: ROLE_LABELS[role],
          createdAt: now,
        };

        set((s) => ({ productionPlans: [plan, ...s.productionPlans] }));
        return { ok: true, id: planId, code: planNumber };
      },

      verifyProductionPlanStock: (planId, notes, role) => {
        const plan = get().productionPlans.find((p) => p.id === planId);
        if (!plan) return { ok: false, error: "Production plan not found." };

        const stockItems = useStockStore.getState().stockItems;
        const catItems = useCatalogueStore.getState().itemsById;
        const reservedStatuses = ["Stock Verified", "Batches Created"];
        const otherPlans = get().productionPlans.filter(
          (p) =>
            p.id !== planId &&
            (reservedStatuses.includes(p.status) ||
              p.ingredients.some((i) => i.allocatedQty > 0.001))
        );

        let anyShortage = false;
        const ingredients = plan.ingredients.map((req) => {
          const si = stockItems.find((x) => x.itemId === req.itemId);
          const storeAvail = si ? si.storeStock : catItems[req.itemId]?.stock ?? 0;
          const spAvail = req.isSemiPrepared
            ? getAvailableSemiPreparedQty(get().semiPreparedBatches, req.itemId)
            : 0;
          const availableQty = round2(storeAvail + spAvail);
          const reserved = round2(
            otherPlans
              .flatMap((p) => p.ingredients)
              .filter((r) => r.itemId === req.itemId)
              .reduce((sum, r) => sum + r.allocatedQty, 0)
          );
          const freeAvail = Math.max(0, round2(availableQty - reserved));
          const allocatedQty = Math.min(req.requiredQty, freeAvail);
          const shortageQty = Math.max(0, round2(req.requiredQty - allocatedQty));
          if (shortageQty > 0) anyShortage = true;
          return {
            ...req,
            availableQty,
            allocatedQty,
            shortageQty,
            verified: true,
          };
        });

        set((s) => ({
          productionPlans: s.productionPlans.map((p) =>
            p.id === planId
              ? {
                  ...p,
                  status: anyShortage ? "Shortage Flagged" : "Stock Verified",
                  ingredients,
                  storeNotes: notes.trim() || p.storeNotes,
                  verifiedAt: new Date().toISOString(),
                }
              : p
          ),
        }));

        return { ok: true, code: plan.planNumber };
      },

      allocatePlanIngredient: (planId, ingredientId, role) => {
        const plan = get().productionPlans.find((p) => p.id === planId);
        if (!plan) return { ok: false, error: "Production plan not found." };
        if (plan.status === "Batches Created" || plan.status === "Completed") {
          return { ok: false, error: "Ingredients can no longer be re-allocated for this plan." };
        }
        const req = plan.ingredients.find((i) => i.id === ingredientId);
        if (!req) return { ok: false, error: "Ingredient requirement not found." };

        const stockItems = useStockStore.getState().stockItems;
        const catItems = useCatalogueStore.getState().itemsById;
        const otherPlans = get().productionPlans.filter(
          (p) => p.id !== planId && p.ingredients.some((i) => i.allocatedQty > 0.001)
        );
        const si = stockItems.find((x) => x.itemId === req.itemId);
        const storeAvail = si ? si.storeStock : catItems[req.itemId]?.stock ?? 0;
        const spAvail = req.isSemiPrepared
          ? getAvailableSemiPreparedQty(get().semiPreparedBatches, req.itemId)
          : 0;
        const availableQty = round2(storeAvail + spAvail);
        const reserved = round2(
          otherPlans
            .flatMap((p) => p.ingredients)
            .filter((r) => r.itemId === req.itemId)
            .reduce((sum, r) => sum + r.allocatedQty, 0)
        );
        const freeAvail = Math.max(0, round2(availableQty - reserved));
        const remainingToAllocate = Math.max(0, round2(req.requiredQty - req.allocatedQty));

        if (remainingToAllocate <= 0.001) {
          return { ok: false, error: "The required quantity is already allocated for this plan." };
        }
        if (freeAvail <= 0.001) {
          return {
            ok: false,
            error: `No free stock available for ${catItems[req.itemId]?.name ?? req.itemId}. Raise a purchase request for the shortage.`,
          };
        }

        const addQty = Math.min(remainingToAllocate, freeAvail);
        const ingredients = plan.ingredients.map((ing) => {
          if (ing.id !== ingredientId) return ing;
          const allocatedQty = round2(ing.allocatedQty + addQty);
          return {
            ...ing,
            availableQty,
            allocatedQty,
            shortageQty: Math.max(0, round2(ing.requiredQty - allocatedQty)),
            verified: true,
          };
        });

        set((s) => ({
          productionPlans: s.productionPlans.map((p) => {
            if (p.id !== planId) return p;
            const allCovered = ingredients.every(
              (i) => i.verified && i.shortageQty <= 0.001
            );
            const anyShortage = ingredients.some((i) => i.shortageQty > 0);
            return {
              ...p,
              ingredients,
              status: allCovered
                ? "Stock Verified"
                : anyShortage
                ? "Shortage Flagged"
                : p.status,
            };
          }),
        }));

        return { ok: true, code: req.itemId };
      },

      createPlanPurchaseRequest: (planId, role, lines) => {
        const plan = get().productionPlans.find((p) => p.id === planId);
        if (!plan) return { ok: false, error: "Production plan not found." };

        const procurement = useProcurementStore.getState();
        if (plan.purchaseRequestCode) {
          const existing = procurement.purchaseRequests.find(
            (r) => r.code === plan.purchaseRequestCode
          );
          const closed = ["Completed", "Delivered", "Cancelled", "Rejected"];
          if (!existing || !closed.includes(existing.status)) {
            return {
              ok: false,
              error: `Purchase Request ${plan.purchaseRequestCode} is still outstanding. Wait for it to be received before raising another.`,
            };
          }
        }

        const requested = lines?.length
          ? lines
          : plan.ingredients
              .filter((i) => i.shortageQty > 0)
              .map((i) => ({ itemId: i.itemId, qty: i.shortageQty }));
        const shortageLines = requested
          .map((line) => {
            const ing = plan.ingredients.find((i) => i.itemId === line.itemId);
            return ing && line.qty > 0 ? { ing, qty: round2(line.qty) } : null;
          })
          .filter((line): line is { ing: ProductionPlanIngredient; qty: number } =>
            Boolean(line)
          );
        if (shortageLines.length === 0) {
          return { ok: false, error: "Select at least one shortage ingredient with a quantity." };
        }

        const itemsById = useCatalogueStore.getState().itemsById;
        const stockItems = useStockStore.getState().stockItems;
        const res = procurement.createMultiItemRequest(
          {
            department: "Main Kitchen",
            priority: "Urgent",
            notes: `R5 ${plan.planNumber} · ${plan.sourceRefLabels.join(", ")} · ${plan.planDate} · Plan ID ${plan.id} · ${shortageLines
              .map((l) => l.ing.usedBy.join("/"))
              .join("; ")}`,
            items: shortageLines.map(({ ing, qty }) => {
              const item = itemsById[ing.itemId];
              const pack = item?.packs[0];
              const factor = pack && pack.factor > 0 ? pack.factor : 1;
              const si = stockItems.find((x) => x.itemId === ing.itemId);
              const storeAvail = si ? si.storeStock : item?.stock ?? 0;
              const semiAvail = ing.isSemiPrepared
                ? getAvailableSemiPreparedQty(get().semiPreparedBatches, ing.itemId)
                : 0;
              return {
                itemId: ing.itemId,
                packId: pack?.id ?? "pack-1",
                requestedQty: Math.max(1, Math.ceil(qty / factor)),
                remarks: `Plan ${plan.planNumber} (${plan.id}) · ${ing.usedBy.join(", ")} · Required ${ing.requiredQty} ${ing.unit} · Available ${round2(storeAvail + semiAvail)} ${ing.unit} · Allocated ${ing.allocatedQty} ${ing.unit} · Shortage ${qty} ${ing.unit} · Urgent`,
              };
            }),
          },
          role
        );
        if (!res.ok) return { ok: false, error: res.error };

        set((s) => ({
          productionPlans: s.productionPlans.map((p) =>
            p.id === planId ? { ...p, purchaseRequestCode: res.code } : p
          ),
        }));
        return { ok: true, code: res.code };
      },

      createBatchesFromPlan: (planId, role) => {
        const plan = get().productionPlans.find((p) => p.id === planId);
        if (!plan) return { ok: false, error: "Production plan not found." };
        if (
          plan.status !== "Stock Verified" &&
          plan.status !== "Shortage Flagged" &&
          plan.status !== "Batches Created"
        ) {
          return {
            ok: false,
            error:
              "Verify ingredient stock first. Shortage lines can still be batched and resolved by the Chef through an urgent material request.",
          };
        }

        const allBatches = [...get().batches];
        const createdIds: string[] = [];
        const skipped: string[] = [];

        for (const line of plan.outputLines) {
          if (line.recipeMissing || line.netQty <= 0) continue;
          const recipe = get().recipes.find((r) => r.id === line.recipeId);
          const approved = recipe ? getApprovedVersion(recipe) : undefined;
          if (!recipe || !approved) {
            skipped.push(line.itemName);
            continue;
          }

          const alreadyPlanned = round2(
            allBatches
              .filter(
                (b) =>
                  b.productionPlanId === plan.id &&
                  b.recipeId === recipe.id &&
                  b.status !== "Rejected"
              )
              .reduce((sum, b) => sum + b.plannedQty, 0)
          );
          const remaining = round2(line.netQty - alreadyPlanned);
          if (remaining <= 0.001) continue;

          const batchNumber = nextSeqCode(
            "BCH-2026-",
            allBatches.map((b) => b.batchNumber)
          );
          const batch = buildProductionBatch(
            recipe,
            approved,
            remaining,
            line.outlets[0]?.outlet ?? "Main Kitchen",
            plan.planDate,
            batchNumber,
            role,
            {
              sourceType: plan.sourceType,
              sourceRefId: plan.sourceRefIds[0],
              sourceRefLabel: plan.sourceRefLabels.join(", "),
              productionPlanId: plan.id,
              productionPlanNumber: plan.planNumber,
              mealPeriod: plan.mealPeriod,
            }
          );
          allBatches.unshift(batch);
          createdIds.push(batch.id);
        }

        if (createdIds.length === 0) {
          return {
            ok: false,
            error:
              skipped.length > 0
                ? `Cannot create batches: no Approved recipe for ${skipped.join(", ")}.`
                : "Production batches already exist for every line on this plan.",
          };
        }

        set((s) => ({
          batches: allBatches,
          productionPlans: s.productionPlans.map((p) =>
            p.id === planId ? { ...p, status: "Batches Created" } : p
          ),
        }));
        return {
          ok: true,
          id: createdIds[0],
          code: `${createdIds.length} batch(es) from ${plan.planNumber}`,
        };
      },

      verifyBatchIngredients: (batchId, role) => {
        const batch = get().batches.find((b) => b.id === batchId);
        if (!batch) return { ok: false, error: "Batch not found." };
        if (
          batch.status === "Completed" ||
          batch.status === "Rejected" ||
          batch.status === "Awaiting Quality Check"
        ) {
          return {
            ok: false,
            error: `Ingredients cannot be verified for a batch that is ${batch.status}.`,
          };
        }
        set((s) => ({
          batches: s.batches.map((b) =>
            b.id === batchId
              ? {
                  ...b,
                  ingredientsVerified: true,
                  ingredientsVerifiedBy: ROLE_LABELS[role],
                  ingredientsVerifiedAt: new Date().toISOString(),
                }
              : b
          ),
        }));
        return { ok: true, code: batch.batchNumber };
      },

      assignBatchChef: (batchId, chefName) => {
        if (!chefName.trim()) return { ok: false, error: "Chef name is required." };
        const batch = get().batches.find((b) => b.id === batchId);
        if (!batch) return { ok: false, error: "Batch not found." };
        set((s) => ({
          batches: s.batches.map((b) =>
            b.id === batchId ? { ...b, assignedChef: chefName.trim() } : b
          ),
        }));
        return { ok: true, code: batch.batchNumber };
      },

      holdProductionBatch: (batchId, reason, role) => {
        const batch = get().batches.find((b) => b.id === batchId);
        if (!batch) return { ok: false, error: "Batch not found." };
        if (batch.status !== "In Progress" && batch.status !== "Ready") {
          return { ok: false, error: `Cannot hold a batch that is ${batch.status}.` };
        }
        set((s) => ({
          batches: s.batches.map((b) =>
            b.id === batchId
              ? {
                  ...b,
                  status: "On Hold",
                  onHoldReason: reason.trim() || `On hold by ${ROLE_LABELS[role]}`,
                }
              : b
          ),
        }));
        return { ok: true, code: batch.batchNumber };
      },

      resumeProductionBatch: (batchId, role) => {
        const batch = get().batches.find((b) => b.id === batchId);
        if (!batch) return { ok: false, error: "Batch not found." };
        if (batch.status !== "On Hold") {
          return { ok: false, error: "Only an On Hold batch can be resumed." };
        }
        set((s) => ({
          batches: s.batches.map((b) =>
            b.id === batchId
              ? {
                  ...b,
                  status: b.stockIssued ? "In Progress" : "Ready",
                  onHoldReason: undefined,
                  staffName: ROLE_LABELS[role],
                }
              : b
          ),
        }));
        return { ok: true, code: batch.batchNumber };
      },

      toggleBatchSopStep: (batchId, stepId) => {
        set((s) => ({
          batches: s.batches.map((b) => {
            if (b.id !== batchId) return b;
            const done = b.sopProgress.completedStepIds;
            const next = done.includes(stepId)
              ? done.filter((id) => id !== stepId)
              : [...done, stepId];
            return {
              ...b,
              sopProgress: {
                ...b.sopProgress,
                completedStepIds: next,
                currentStep: next.length,
              },
            };
          }),
        }));
      },

      distributeBatch: (batchId, input, role) => {
        const batch = get().batches.find((b) => b.id === batchId);
        if (!batch) return { ok: false, error: "Batch not found." };
        if (batch.status !== "Completed" || !batch.stockPosted) {
          return {
            ok: false,
            error: "Only batches approved in this QC cycle can be distributed.",
          };
        }
        const recipe = get().recipes.find((r) => r.id === batch.recipeId);
        if (!recipe) return { ok: false, error: "Recipe not found." };
        if (recipe.outputType !== "Finished Dish") {
          return {
            ok: false,
            error:
              "Semi-prepared output is consumed inside production and cannot be distributed to outlets.",
          };
        }

        const qty = round2(input.qty);
        const receivedQty = round2(input.receivedQty);
        if (qty <= 0) return { ok: false, error: "Distribution quantity must be greater than zero." };
        if (receivedQty < 0 || receivedQty > qty) {
          return { ok: false, error: "Received quantity must be between 0 and the issued quantity." };
        }

        const accepted = round2(batch.acceptedQty ?? batch.actualOutputQty);
        const already = round2(
          (batch.distributions ?? []).reduce((sum, d) => sum + d.qty, 0)
        );
        const remaining = round2(accepted - already);
        if (qty > remaining + 0.001) {
          return {
            ok: false,
            error: `Only ${remaining} ${batch.outputUnit} of approved output remains to distribute.`,
          };
        }

        const finished = get().finishedGoods.find(
          (f) => f.itemId === recipe.outputItemId
        );
        if (!finished || finished.qty + 0.001 < qty) {
          return {
            ok: false,
            error: "Finished stock is insufficient for this distribution.",
          };
        }

        const stockState = useStockStore.getState();
        const si = stockState.getStockItem(recipe.outputItemId);
        if (!si) {
          return {
            ok: false,
            error: "Finished stock is not posted to the store ledger for this output item.",
          };
        }
        if (si.storeStock + 0.001 < qty) {
          return {
            ok: false,
            error: `Main Store finished stock is only ${round2(si.storeStock)} ${batch.outputUnit}.`,
          };
        }

        const now = new Date().toISOString();
        const date = now.slice(0, 10);
        const time = new Date().toTimeString().slice(0, 5);
        const actor = ROLE_LABELS[role];

        if (si) {
          const outletKey: StockOutlet | null =
            input.outlet === "Outlet A" || input.outlet === "Outlet B"
              ? input.outlet
              : null;
          const nextStore = Math.max(0, round2(si.storeStock - qty));
          const nextOutlet = outletKey
            ? round2((si.outletStock[outletKey] ?? 0) + qty)
            : 0;
          const totalAfter =
            nextStore +
            (outletKey === "Outlet A" ? nextOutlet : si.outletStock["Outlet A"] ?? 0) +
            (outletKey === "Outlet B" ? nextOutlet : si.outletStock["Outlet B"] ?? 0);
          stockState.updateStockItem(recipe.outputItemId, {
            storeStock: nextStore,
            outletStock: outletKey
              ? { ...si.outletStock, [outletKey]: nextOutlet }
              : si.outletStock,
            lastMovementDate: date,
            lastIssueDate: date,
          });

          const ledgerEntries: LedgerEntry[] = [
            {
              id: `led-dist-out-${Date.now()}`,
              itemId: recipe.outputItemId,
              date,
              time,
              docNumber: batch.batchNumber,
              type: "Transfer Out",
              description: `Distribution ${batch.batchNumber} to ${input.outlet}`,
              qtyIn: 0,
              qtyOut: qty,
              unitPrice: si.avgCost,
              runningBalance: totalAfter,
              location: "Main Store",
              reference: batch.productionPlanNumber ?? batch.batchNumber,
              source: "Production Distribution",
              user: actor,
            },
          ];
          if (outletKey) {
            ledgerEntries.push({
              id: `led-dist-in-${Date.now()}`,
              itemId: recipe.outputItemId,
              date,
              time,
              docNumber: batch.batchNumber,
              type: "Transfer In",
              description: `Received ${batch.batchNumber} at ${input.outlet}`,
              qtyIn: qty,
              qtyOut: 0,
              unitPrice: si.avgCost,
              runningBalance: totalAfter,
              location: outletKey,
              reference: `${batch.batchNumber} · received ${receivedQty}`,
              source: "Production Distribution",
              user: actor,
            });
          }
          useStockStore.setState((prev) => ({
            ledger: [...prev.ledger, ...ledgerEntries],
          }));
        }

        set((s) => ({
          finishedGoods: s.finishedGoods.map((f) =>
            f.itemId === recipe.outputItemId
              ? { ...f, qty: Math.max(0, round2(f.qty - qty)), updatedAt: now }
              : f
          ),
          batches: s.batches.map((b) =>
            b.id === batchId
              ? {
                  ...b,
                  distributions: [
                    ...(b.distributions ?? []),
                    {
                      id: `dist-${Date.now()}`,
                      outlet: input.outlet,
                      qty,
                      receivedQty,
                      unit: b.outputUnit,
                      distributedAt: now,
                      distributedBy: actor,
                      notes: input.notes?.trim() || undefined,
                    },
                  ],
                }
              : b
          ),
        }));
        return { ok: true, code: batch.batchNumber };
      },

      raiseProductionMaterialRequest: (input, role) => {
        const batch = get().batches.find((b) => b.id === input.batchId);
        if (!batch) return { ok: false, error: "Batch not found." };
        if (
          batch.status === "Completed" ||
          batch.status === "Rejected" ||
          batch.status === "Awaiting Quality Check"
        ) {
          return {
            ok: false,
            error: `Cannot raise a material request for a batch that is ${batch.status}.`,
          };
        }
        const line = batch.ingredientUsages.find((u) => u.itemId === input.itemId);
        if (!line) {
          return { ok: false, error: "Selected ingredient is not part of this batch." };
        }
        if (!input.reason.trim()) {
          return { ok: false, error: "Reason for the urgent material request is required." };
        }
        const shortageQty = round2(input.requiredQty - input.availableQty);
        if (shortageQty <= 0) {
          return { ok: false, error: "Shortage quantity must be greater than zero." };
        }
        const duplicate = get().materialRequests.some(
          (r) =>
            r.batchId === batch.id &&
            r.itemId === input.itemId &&
            (r.status === "Pending Store Manager" || r.status === "Purchase Requested")
        );
        if (duplicate) {
          return {
            ok: false,
            error: "An open material request already exists for this ingredient.",
          };
        }

        const now = new Date().toISOString();
        const requestNumber = nextSeqCode(
          "PMR-",
          get().materialRequests.map((r) => r.requestNumber)
        );
        const request: ProductionMaterialRequest = {
          id: `pmr-${Date.now()}`,
          requestNumber,
          batchId: batch.id,
          batchNumber: batch.batchNumber,
          productionPlanId: batch.productionPlanId,
          productionPlanNumber: batch.productionPlanNumber,
          itemId: input.itemId,
          requiredQty: input.requiredQty,
          availableQty: input.availableQty,
          shortageQty,
          unit: line.unit,
          reason: input.reason.trim(),
          status: "Pending Store Manager",
          requestedBy: ROLE_LABELS[role],
          requestedAt: now,
        };

        set((s) => ({
          materialRequests: [request, ...s.materialRequests],
          batches: s.batches.map((b) =>
            b.id === batch.id
              ? {
                  ...b,
                  status: "On Hold",
                  onHoldReason: `Urgent material request ${requestNumber}: ${input.reason.trim()}`,
                }
              : b
          ),
        }));
        return { ok: true, id: request.id, code: requestNumber };
      },

      resolveProductionMaterialRequest: (requestId, action, options, role) => {
        const request = get().materialRequests.find((r) => r.id === requestId);
        if (!request) return { ok: false, error: "Material request not found." };
        const item = useCatalogueStore.getState().itemsById[request.itemId];
        const stockState = useStockStore.getState();
        const now = new Date().toISOString();
        const date = now.slice(0, 10);
        const time = new Date().toTimeString().slice(0, 5);
        const actor = ROLE_LABELS[role];

        if (action === "issue") {
          const si = ensureProductionStockItem(request.itemId, date);
          if (si.storeStock + 0.001 < request.shortageQty) {
            return {
              ok: false,
              error: `Main Store only has ${round2(si.storeStock)} ${request.unit}. Use Transfer or Urgent Purchase.`,
            };
          }
          const nextStore = round2(si.storeStock - request.shortageQty);
          const totalAfter =
            nextStore +
            (si.outletStock["Outlet A"] ?? 0) +
            (si.outletStock["Outlet B"] ?? 0);
          stockState.updateStockItem(request.itemId, {
            storeStock: nextStore,
            lastIssueDate: date,
            lastMovementDate: date,
          });
          useStockStore.setState((prev) => ({
            ledger: [
              ...prev.ledger,
              {
                id: `led-pmr-${Date.now()}`,
                itemId: request.itemId,
                date,
                time,
                docNumber: request.requestNumber,
                type: "Stock Out",
                description: `Urgent production issue for ${request.batchNumber}`,
                qtyIn: 0,
                qtyOut: request.shortageQty,
                unitPrice: si.avgCost,
                runningBalance: totalAfter,
                location: "Main Store",
                reference: request.batchNumber,
                source: "Production Urgent Issue",
                user: actor,
              },
            ],
          }));

          set((s) => ({
            materialRequests: s.materialRequests.map((r) =>
              r.id === requestId
                ? {
                    ...r,
                    status: "Issued from Store",
                    resolutionNotes: options.notes || "Issued from Main Store",
                    resolvedBy: actor,
                    resolvedAt: now,
                  }
                : r
            ),
            batches: s.batches.map((b) =>
              b.id === request.batchId
                ? {
                    ...b,
                    issuedMaterials: [
                      ...(b.issuedMaterials ?? []),
                      {
                        itemId: request.itemId,
                        qty: request.shortageQty,
                        unit: request.unit,
                      },
                    ],
                    onHoldReason: undefined,
                    ingredientsVerified: false,
                    ingredientsVerifiedBy: undefined,
                    ingredientsVerifiedAt: undefined,
                  }
                : b
            ),
          }));
          return { ok: true, code: request.requestNumber };
        }

        if (action === "transfer") {
          const sourceOutlet = options.sourceOutlet ?? "Outlet A";
          if (sourceOutlet === "Main Store") {
            return { ok: false, error: "Select Outlet A or Outlet B as the transfer source." };
          }
          const si = stockState.getStockItem(request.itemId);
          const outletAvail = si?.outletStock[sourceOutlet] ?? 0;
          if (!si || outletAvail + 0.001 < request.shortageQty) {
            return {
              ok: false,
              error: `Insufficient stock in ${sourceOutlet} (${round2(outletAvail)} ${request.unit} available).`,
            };
          }
          const nextOutlet = round2(outletAvail - request.shortageQty);
          const nextStore = round2(si.storeStock + request.shortageQty);
          stockState.updateStockItem(request.itemId, {
            storeStock: nextStore,
            outletStock: { ...si.outletStock, [sourceOutlet]: nextOutlet },
            lastMovementDate: date,
          });
          useStockStore.setState((prev) => ({
            ledger: [
              ...prev.ledger,
              {
                id: `led-pmr-trf-out-${Date.now()}`,
                itemId: request.itemId,
                date,
                time,
                docNumber: request.requestNumber,
                type: "Transfer Out",
                description: `Urgent production transfer from ${sourceOutlet}`,
                qtyIn: 0,
                qtyOut: request.shortageQty,
                unitPrice: si.avgCost,
                runningBalance: nextStore + nextOutlet,
                location: sourceOutlet,
                reference: request.batchNumber,
                source: "Production Urgent Transfer",
                user: actor,
              },
              {
                id: `led-pmr-trf-in-${Date.now()}`,
                itemId: request.itemId,
                date,
                time,
                docNumber: request.requestNumber,
                type: "Transfer In",
                description: `Urgent production transfer from ${sourceOutlet} to Main Store`,
                qtyIn: request.shortageQty,
                qtyOut: 0,
                unitPrice: si.avgCost,
                runningBalance: nextStore + nextOutlet,
                location: "Main Store",
                reference: request.batchNumber,
                source: "Production Urgent Transfer",
                user: actor,
              },
            ],
          }));
          set((s) => ({
            materialRequests: s.materialRequests.map((r) =>
              r.id === requestId
                ? {
                    ...r,
                    status: "Transferred from Outlet",
                    resolutionNotes: options.notes || `Transferred from ${sourceOutlet}`,
                    resolvedBy: actor,
                    resolvedAt: now,
                  }
                : r
            ),
            batches: s.batches.map((b) =>
              b.id === request.batchId
                ? {
                    ...b,
                    onHoldReason: undefined,
                    ingredientsVerified: false,
                    ingredientsVerifiedBy: undefined,
                    ingredientsVerifiedAt: undefined,
                  }
                : b
            ),
          }));
          return { ok: true, code: request.requestNumber };
        }

        if (action === "purchase") {
          const pack = item?.packs[0];
          const factor = pack && pack.factor > 0 ? pack.factor : 1;
          const pr = useProcurementStore.getState().createMultiItemRequest(
            {
              department: "Main Kitchen",
              priority: "Urgent",
              notes: `Urgent production material for ${request.batchNumber}: ${request.reason}`,
              items: [
                {
                  itemId: request.itemId,
                  packId: pack?.id ?? "pack-1",
                  requestedQty: Math.max(
                    1,
                    Math.ceil(request.shortageQty / factor)
                  ),
                  remarks: `Batch ${request.batchNumber} shortfall: ${request.shortageQty} ${request.unit}`,
                },
              ],
            },
            role
          );
          if (!pr.ok) return { ok: false, error: pr.error };
          set((s) => ({
            materialRequests: s.materialRequests.map((r) =>
              r.id === requestId
                ? {
                    ...r,
                    status: "Purchase Requested",
                    linkedPrCode: pr.code,
                    resolutionNotes: options.notes || `Forwarded as ${pr.code}`,
                    resolvedBy: actor,
                    resolvedAt: now,
                  }
                : r
            ),
          }));
          return { ok: true, code: pr.code };
        }

        // fulfill_purchase: receive the urgent purchase and release it to the kitchen
        const receive = ensureProductionStockItem(request.itemId, date, 0);
        stockState.applyStockIn({
          itemId: request.itemId,
          packId: item?.packs[0]?.id ?? "pack-1",
          qtyPacks: request.shortageQty,
          unitPricePerPack: receive.avgCost,
          factor: 1,
          date,
          docNumber: request.linkedPrCode ?? request.requestNumber,
          reference: request.batchNumber,
          source: "Production Urgent Receipt",
          remarks: `Urgent material received for ${request.batchNumber}`,
        });
        set((s) => ({
          materialRequests: s.materialRequests.map((r) =>
            r.id === requestId
              ? {
                  ...r,
                  status: "Fulfilled",
                  resolutionNotes: options.notes || "Urgent purchase received and available in Main Store",
                  resolvedBy: actor,
                  resolvedAt: now,
                }
              : r
          ),
          batches: s.batches.map((b) =>
            b.id === request.batchId
              ? {
                  ...b,
                  onHoldReason: undefined,
                  ingredientsVerified: false,
                  ingredientsVerifiedBy: undefined,
                  ingredientsVerifiedAt: undefined,
                }
              : b
          ),
        }));
        return { ok: true, code: request.requestNumber };
      },

      createProductionBatch: (input, role) => {
        const recipe = get().recipes.find((r) => r.id === input.recipeId);
        if (!recipe) return { ok: false, error: "Recipe not found." };
        const approved = getApprovedVersion(recipe);
        if (!approved) {
          return {
            ok: false,
            error: `Cannot create batch: "${recipe.name}" does not have an Approved recipe version.`,
          };
        }
        if (input.plannedQty <= 0) {
          return { ok: false, error: "Planned quantity must be greater than zero." };
        }

        const batchRatio = approved.outputQty > 0 ? input.plannedQty / approved.outputQty : 1;
        const costInfo = computeRecipeCost(approved);
        const standardCost = round2(
          costInfo.totalStandardCost * batchRatio
        );
        const batchNumber = nextSeqCode(
          "BCH-2026-",
          get().batches.map((b) => b.batchNumber)
        );
        const batchId = `bch-${Date.now()}`;

        const usages = approved.ingredients.map((ing) => {
          const qty = scaleIngredientQty(ing, batchRatio);
          return {
            ingredientId: ing.id,
            itemId: ing.itemId,
            standardQty: qty,
            actualQty: qty,
            unit: ing.unit,
            unitCost: ing.unitCost,
            actualUnitCost: ing.unitCost,
            isSemiPrepared: ing.isSemiPrepared,
          };
        });

        const newBatch: ProductionBatch = {
          id: batchId,
          batchNumber,
          recipeId: recipe.id,
          versionId: approved.id,
          versionNumber: approved.versionNumber,
          outlet: input.outlet,
          plannedDate: input.plannedDate || "2026-12-03",
          plannedQty: input.plannedQty,
          actualOutputQty: 0,
          outputUnit: approved.outputUnit,
          status: "Ready",
          ingredientUsages: usages,
          wastages: [],
          sopProgress: {
            currentStep: 0,
            completedStepIds: [],
            temperatures: {},
            offlineMode: false,
          },
          staffName: ROLE_LABELS[role],
          actualLabourMinutes: 0,
          standardCost,
          actualCost: standardCost,
          inspections: [],
          issuedMaterials: [],
          ingredientsVerified: false,
          createdAt: new Date().toISOString(),
        };

        set((s) => ({ batches: [newBatch, ...s.batches] }));
        return { ok: true, id: batchId, code: batchNumber };
      },

      startProductionBatch: (batchId, role) => {
        const batch = get().batches.find((b) => b.id === batchId);
        if (!batch) return { ok: false, error: "Batch not found." };
        if (batch.status !== "Planned" && batch.status !== "Ready") {
          return { ok: false, error: `Batch is already ${batch.status}.` };
        }
        if (batch.stockIssued) {
          return {
            ok: false,
            error: "Raw materials were already deducted for this batch. Resuming will not deduct stock twice.",
          };
        }
        if (!batch.ingredientsVerified) {
          return {
            ok: false,
            error:
              "Chef must verify the issued ingredients before production can start.",
          };
        }

        const stockState = useStockStore.getState();
        const catItems = useCatalogueStore.getState().itemsById;
        const todayStr = new Date().toISOString().slice(0, 10);
        const timeStr = new Date().toTimeString().slice(0, 5);
        const actor = ROLE_LABELS[role];
        // Material rows may not exist for later catalogue items — create them so
        // consumption is posted to the ledger instead of silently skipped.
        for (const usage of batch.ingredientUsages) {
          ensureProductionStockItem(usage.itemId, todayStr);
        }
        const issuedFor = (itemId: string) =>
          round2(
            (batch.issuedMaterials ?? [])
              .filter((m) => m.itemId === itemId)
              .reduce((sum, m) => sum + m.qty, 0)
          );

        // Validate raw material availability before deducting
        for (const usage of batch.ingredientUsages) {
          const requiredQty = Math.max(
            0,
            round2(usage.standardQty - issuedFor(usage.itemId))
          );
          if (requiredQty <= 0.001) continue;
          if (usage.isSemiPrepared) {
            const availSP = get()
              .semiPreparedBatches.filter((sp) => {
                if (sp.itemId !== usage.itemId) return false;
                const st = getSemiPreparedStatus(sp);
                return st === "Fresh" || st === "Near Expiry";
              })
              .reduce((sum, sp) => sum + (sp.preparedQty - sp.consumedQty), 0);

            if (availSP + 0.001 < requiredQty) {
              const si = stockState.getStockItem(usage.itemId);
              const storeAvail = si ? si.storeStock : 0;
              if (storeAvail + availSP + 0.001 < requiredQty) {
                return {
                  ok: false,
                  error: `Insufficient semi-prepared / store stock for ${catItems[usage.itemId]?.name ?? usage.itemId}. Required ${requiredQty} ${usage.unit}. Raise an urgent material request.`,
                };
              }
            }
          } else {
            const si = stockState.getStockItem(usage.itemId);
            const avail = si ? si.storeStock : catItems[usage.itemId]?.stock ?? 0;
            if (avail + 0.001 < requiredQty) {
              return {
                ok: false,
                error: `Insufficient store stock for ${catItems[usage.itemId]?.name ?? usage.itemId}. Available ${avail} ${usage.unit}, required ${requiredQty} ${usage.unit}. Raise an urgent material request.`,
              };
            }
          }
        }

        // Deduct raw materials from Module 3 Stock Store & Semi-Prepared FIFO

        for (const usage of batch.ingredientUsages) {
          let remainingToDeduct = Math.max(
            0,
            round2(usage.standardQty - issuedFor(usage.itemId))
          );

          // Consume FIFO from Semi-Prepared stock first if applicable
          if (usage.isSemiPrepared) {
            const eligible = get()
              .semiPreparedBatches.filter((sp) => {
                if (sp.itemId !== usage.itemId) return false;
                const st = getSemiPreparedStatus(sp);
                return st === "Fresh" || st === "Near Expiry";
              })
              .sort((a, b) => a.prepDate.localeCompare(b.prepDate));

            for (const sp of eligible) {
              if (remainingToDeduct <= 0.001) break;
              const avail = round2(sp.preparedQty - sp.consumedQty);
              const take = Math.min(avail, remainingToDeduct);
              if (take > 0) {
                get().consumeSemiPreparedBatch(sp.id, take, batch.batchNumber, role);
                remainingToDeduct = round2(remainingToDeduct - take);
              }
            }
          }

          if (remainingToDeduct > 0.001) {
            const si = stockState.getStockItem(usage.itemId);
            if (si) {
              const nextStore = Math.max(0, round2(si.storeStock - remainingToDeduct));
              const totalAfter =
                nextStore +
                (si.outletStock["Outlet A"] ?? 0) +
                (si.outletStock["Outlet B"] ?? 0);

              stockState.updateStockItem(usage.itemId, {
                storeStock: nextStore,
                lastIssueDate: todayStr,
                lastMovementDate: todayStr,
              });

              useStockStore.setState((prev) => ({
                ledger: [
                  ...prev.ledger,
                  {
                    id: `led-prod-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                    itemId: usage.itemId,
                    date: todayStr,
                    time: timeStr,
                    docNumber: batch.batchNumber,
                    type: "Stock Out",
                    description: `Issued for production batch ${batch.batchNumber}`,
                    qtyIn: 0,
                    qtyOut: remainingToDeduct,
                    unitPrice: usage.unitCost,
                    runningBalance: totalAfter,
                    location: "Main Store",
                    reference: batch.batchNumber,
                    source: "Production Issue",
                    user: actor,
                  },
                ],
              }));
            }
          }
        }

        set((s) => ({
          batches: s.batches.map((b) =>
            b.id === batchId
              ? {
                  ...b,
                  status: "In Progress",
                  startTime: new Date().toISOString(),
                  staffName: actor,
                  stockIssued: true,
                }
              : b
          ),
        }));

        return { ok: true, id: batchId, code: batch.batchNumber };
      },

      updateBatchExecution: (batchId, patch) => {
        set((s) => ({
          batches: s.batches.map((b) => {
            if (b.id !== batchId) return b;
            const nextUsages = patch.ingredientUsages ?? b.ingredientUsages;
            const nextLabour = patch.actualLabourMinutes ?? b.actualLabourMinutes;
            const recipe = s.recipes.find((r) => r.id === b.recipeId);
            const ver = recipe?.versions.find((v) => v.id === b.versionId);
            const otherNonLabour = ver
              ? ver.otherCosts
                  .filter((c) => c.category !== "Labour")
                  .reduce((sum, c) => sum + c.amount, 0) *
                (ver.outputQty > 0 ? b.plannedQty / ver.outputQty : 1)
              : 0;
            const ingTotal = nextUsages.reduce(
              (sum, u) => sum + u.actualQty * u.actualUnitCost,
              0
            );
            const actualCost = round2(ingTotal + otherNonLabour + nextLabour * 4);

            return {
              ...b,
              ...patch,
              actualCost,
            };
          }),
        }));
      },

      submitBatchForQualityCheck: (batchId, actualOutputQty, actualLabourMinutes) => {
        const batch = get().batches.find((b) => b.id === batchId);
        if (!batch) return { ok: false, error: "Batch not found." };
        if (actualOutputQty <= 0) {
          return { ok: false, error: "Actual output quantity must be greater than zero." };
        }
        set((s) => ({
          batches: s.batches.map((b) =>
            b.id === batchId
              ? {
                  ...b,
                  actualOutputQty,
                  actualLabourMinutes,
                  endTime: new Date().toISOString(),
                  status: "Awaiting Quality Check",
                }
              : b
          ),
        }));
        return { ok: true, code: batch.batchNumber };
      },

      inspectBatch: (batchId, input, role) => {
        const batch = get().batches.find((b) => b.id === batchId);
        if (!batch) return { ok: false, error: "Batch not found." };
        if (batch.status !== "Awaiting Quality Check") {
          return { ok: false, error: "Batch is not awaiting quality check." };
        }
        if (input.decision === "Reject" && !input.remarks.trim()) {
          return { ok: false, error: "Rejection reason is mandatory." };
        }
        if (input.decision === "Pass" && batch.stockPosted) {
          return {
            ok: false,
            error: "Accepted output for this batch is already in finished stock.",
          };
        }

        const acceptedQty =
          input.decision === "Pass"
            ? round2(input.acceptedQty ?? batch.actualOutputQty)
            : 0;
        const rejectedQty = round2(
          input.rejectedQty ??
            (input.decision === "Reject" ? batch.actualOutputQty : 0)
        );
        const wastageQty = round2(input.wastageQty ?? 0);
        if (acceptedQty < 0 || rejectedQty < 0 || wastageQty < 0) {
          return { ok: false, error: "QC quantities cannot be negative." };
        }
        if (input.decision === "Pass" && acceptedQty <= 0) {
          return {
            ok: false,
            error: "Accepted quantity must be greater than zero to release finished stock.",
          };
        }
        if (
          input.decision === "Pass" &&
          round2(acceptedQty + rejectedQty + wastageQty) > batch.actualOutputQty + 0.001
        ) {
          return {
            ok: false,
            error: `Accepted + rejected + wastage cannot exceed actual output (${batch.actualOutputQty} ${batch.outputUnit}).`,
          };
        }

        const recipe = get().recipes.find((r) => r.id === batch.recipeId);
        const version = recipe?.versions.find((v) => v.id === batch.versionId);
        const now = new Date().toISOString();
        const actor = ROLE_LABELS[role];

        const inspection: QualityInspection = {
          ...input,
          acceptedQty,
          rejectedQty,
          wastageQty,
          id: `ins-${Date.now()}`,
          batchId,
          inspectedBy: actor,
          inspectedAt: now,
        };

        if (input.decision === "Pass" && recipe && !batch.stockPosted) {
          // Semi-Prepared output stays in R8 (FIFO/expiry) and is consumed by later batches.
          if (recipe.outputType === "Semi-Prepared") {
            const spCode = nextSeqCode(
              "SPB-",
              get().semiPreparedBatches.map((sp) => sp.batchNumber)
            );
            const shelfHours = version?.shelfLifeHours ?? 48;
            const expDate = new Date(Date.now() + shelfHours * 3600 * 1000)
              .toISOString()
              .slice(0, 10);

            const newSP: SemiPreparedBatch = {
              id: `spb-${Date.now()}`,
              itemId: recipe.outputItemId,
              recipeId: recipe.id,
              batchNumber: spCode,
              preparedQty: acceptedQty,
              consumedQty: 0,
              unit: batch.outputUnit as RecipeOutputUnit,
              prepDate: now.slice(0, 10),
              expiryDate: expDate,
              shelfLifeHours: shelfHours,
              storageLocation: version?.storageInstructions ?? "Main Chiller",
              consumptionLogs: [],
            };
            set((s) => ({
              semiPreparedBatches: [newSP, ...s.semiPreparedBatches],
            }));
          } else {
            // Finished dish: post accepted quantity only to Module 3 / finished goods.
            const stockState = useStockStore.getState();
            // Ensure the output item has a stock row so the accepted qty is actually posted.
            ensureProductionStockItem(recipe.outputItemId, now.slice(0, 10), 0);
            const unitCost =
              batch.actualOutputQty > 0
                ? round2(batch.actualCost / batch.actualOutputQty)
                : 0;
            stockState.applyStockIn({
              itemId: recipe.outputItemId,
              packId: "prod-out",
              qtyPacks: acceptedQty,
              unitPricePerPack: unitCost,
              factor: 1,
              date: now.slice(0, 10),
              docNumber: batch.batchNumber,
              reference: `${recipe.code} v${batch.versionNumber}`,
              source: "Production Output",
              remarks: `QC Passed (${input.overallScore.toFixed(1)}/5) · accepted ${acceptedQty}/${batch.actualOutputQty}`,
            });
            set((s) => {
              const existing = s.finishedGoods.find(
                (f) => f.itemId === recipe.outputItemId
              );
              return {
                finishedGoods: existing
                  ? s.finishedGoods.map((f) =>
                      f.itemId === recipe.outputItemId
                        ? { ...f, qty: round2(f.qty + acceptedQty), updatedAt: now }
                        : f
                    )
                  : [
                      ...s.finishedGoods,
                      {
                        itemId: recipe.outputItemId,
                        qty: acceptedQty,
                        updatedAt: now,
                      },
                    ],
              };
            });
          }
        }

        set((s) => ({
          batches: s.batches.map((b) => {
            if (b.id !== batchId) return b;
            const nextStatus =
              input.decision === "Pass"
                ? "Completed"
                : input.decision === "Adjust and Recheck"
                ? "Adjustment Required"
                : "Rejected";
            const qcWastages = [
              ...(rejectedQty > 0
                ? [
                    {
                      id: `w-qcr-${Date.now()}`,
                      qty: rejectedQty,
                      unit: b.outputUnit,
                      reason: `QC rejected: ${input.remarks || "quality failure"}`,
                      recordedAt: now,
                    },
                  ]
                : []),
              ...(wastageQty > 0
                ? [
                    {
                      id: `w-qcw-${Date.now()}`,
                      qty: wastageQty,
                      unit: b.outputUnit,
                      reason: `QC wastage: ${input.remarks || "handling loss"}`,
                      recordedAt: now,
                    },
                  ]
                : []),
            ];
            const nextWastages =
              qcWastages.length > 0
                ? [...b.wastages, ...qcWastages]
                : b.wastages;

            return {
              ...b,
              status: nextStatus,
              acceptedQty:
                input.decision === "Pass" ? acceptedQty : 0,
              stockPosted:
                b.stockPosted || (input.decision === "Pass" && Boolean(recipe)),
              wastages: nextWastages,
              inspections: [inspection, ...b.inspections],
            };
          }),
        }));

        return { ok: true, code: batch.batchNumber };
      },

      consumeSemiPreparedBatch: (semiPreparedId, qty, batchNumberUsedIn, role) => {
        const sp = get().semiPreparedBatches.find((b) => b.id === semiPreparedId);
        if (!sp) return { ok: false, error: "Semi-prepared batch not found." };
        const st = getSemiPreparedStatus(sp);
        if (st === "Expired") {
          return { ok: false, error: `Cannot consume ${sp.batchNumber}: batch is Expired.` };
        }
        if (st === "Fully Consumed") {
          return { ok: false, error: `Batch ${sp.batchNumber} is already fully consumed.` };
        }
        const remaining = round2(sp.preparedQty - sp.consumedQty);
        if (qty <= 0 || qty > remaining + 0.001) {
          return {
            ok: false,
            error: `Cannot consume ${qty} ${sp.unit}. Only ${remaining} ${sp.unit} remaining.`,
          };
        }

        // Enforce FIFO: warn/check if an older Fresh/Near Expiry batch of same item exists
        const olderAvailable = get().semiPreparedBatches.find(
          (other) =>
            other.id !== sp.id &&
            other.itemId === sp.itemId &&
            other.prepDate < sp.prepDate &&
            (getSemiPreparedStatus(other) === "Fresh" ||
              getSemiPreparedStatus(other) === "Near Expiry")
        );
        if (olderAvailable) {
          return {
            ok: false,
            error: `FIFO Violation: Consume older batch ${olderAvailable.batchNumber} (${olderAvailable.prepDate}) first.`,
          };
        }

        set((s) => ({
          semiPreparedBatches: s.semiPreparedBatches.map((b) =>
            b.id === semiPreparedId
              ? {
                  ...b,
                  consumedQty: round2(b.consumedQty + qty),
                  consumptionLogs: [
                    {
                      id: `spl-${Date.now()}`,
                      batchNumberUsedIn: batchNumberUsedIn || "Kitchen Prep",
                      qtyConsumed: qty,
                      consumedAt: new Date().toISOString(),
                      consumedBy: ROLE_LABELS[role],
                    },
                    ...b.consumptionLogs,
                  ],
                }
              : b
          ),
        }));
        return { ok: true, code: sp.batchNumber };
      },

      resetDemoData: () => {
        set({
          recipes: initialRecipes,
          trials: initialTrials,
          outletDemands: initialOutletDemands,
          batches: initialBatches,
          semiPreparedBatches: initialSemiPreparedBatches,
          productionPlans: [],
          finishedGoods: [],
          materialRequests: [],
        });
      },
    }),
    {
      name: "hotelpro-module4-recipes",
      storage: createJSONStorage(() => localStorage),
    }
  )
);
