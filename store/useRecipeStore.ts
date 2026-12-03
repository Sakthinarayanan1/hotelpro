"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { useStockStore } from "@/store/useStockStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { ROLE_LABELS } from "@/lib/permissions";
import { round2 } from "@/lib/procurement-utils";
import {
  canPromoteToApproved,
  computeRecipeCost,
  getActiveVersion,
  getApprovedVersion,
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
import type {
  OutletDemand,
  ProductionBatch,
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

interface RecipeState {
  recipes: Recipe[];
  trials: ScaleUpTrial[];
  outletDemands: OutletDemand[];
  batches: ProductionBatch[];
  semiPreparedBatches: SemiPreparedBatch[];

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

        const stockState = useStockStore.getState();
        const catItems = useCatalogueStore.getState().itemsById;

        // Validate raw material availability before deducting
        for (const usage of batch.ingredientUsages) {
          if (usage.isSemiPrepared) {
            const availSP = get()
              .semiPreparedBatches.filter((sp) => {
                if (sp.itemId !== usage.itemId) return false;
                const st = getSemiPreparedStatus(sp);
                return st === "Fresh" || st === "Near Expiry";
              })
              .reduce((sum, sp) => sum + (sp.preparedQty - sp.consumedQty), 0);

            if (availSP + 0.001 < usage.standardQty) {
              const si = stockState.getStockItem(usage.itemId);
              const storeAvail = si ? si.storeStock : 0;
              if (storeAvail + availSP + 0.001 < usage.standardQty) {
                return {
                  ok: false,
                  error: `Insufficient semi-prepared / store stock for ${catItems[usage.itemId]?.name ?? usage.itemId}. Required ${usage.standardQty} ${usage.unit}.`,
                };
              }
            }
          } else {
            const si = stockState.getStockItem(usage.itemId);
            const avail = si ? si.storeStock : catItems[usage.itemId]?.stock ?? 0;
            if (avail + 0.001 < usage.standardQty) {
              return {
                ok: false,
                error: `Insufficient store stock for ${catItems[usage.itemId]?.name ?? usage.itemId}. Available ${avail} ${usage.unit}, required ${usage.standardQty} ${usage.unit}.`,
              };
            }
          }
        }

        // Deduct raw materials from Module 3 Stock Store & Semi-Prepared FIFO
        const todayStr = new Date().toISOString().slice(0, 10);
        const timeStr = new Date().toTimeString().slice(0, 5);
        const actor = ROLE_LABELS[role];

        for (const usage of batch.ingredientUsages) {
          let remainingToDeduct = usage.standardQty;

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

        const recipe = get().recipes.find((r) => r.id === batch.recipeId);
        const version = recipe?.versions.find((v) => v.id === batch.versionId);
        const now = new Date().toISOString();
        const actor = ROLE_LABELS[role];

        const inspection: QualityInspection = {
          ...input,
          id: `ins-${Date.now()}`,
          batchId,
          inspectedBy: actor,
          inspectedAt: now,
        };

        if (input.decision === "Pass" && recipe) {
          // Release accepted finished stock into Module 3
          const stockState = useStockStore.getState();
          const unitCost =
            batch.actualOutputQty > 0
              ? round2(batch.actualCost / batch.actualOutputQty)
              : 0;
          stockState.applyStockIn({
            itemId: recipe.outputItemId,
            packId: "prod-out",
            qtyPacks: batch.actualOutputQty,
            unitPricePerPack: unitCost,
            factor: 1,
            date: now.slice(0, 10),
            docNumber: batch.batchNumber,
            reference: `${recipe.code} v${batch.versionNumber}`,
            source: "Production Output",
            remarks: `QC Passed (${input.overallScore.toFixed(1)}/5)`,
          });

          // If Semi-Prepared recipe, also create R8 Semi-Prepared Stock batch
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
              preparedQty: batch.actualOutputQty,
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
            const nextWastages =
              input.decision === "Reject"
                ? [
                    ...b.wastages,
                    {
                      id: `w-${Date.now()}`,
                      qty: b.actualOutputQty,
                      unit: b.outputUnit,
                      reason: `QC Rejected: ${input.remarks}`,
                      recordedAt: now,
                    },
                  ]
                : b.wastages;

            return {
              ...b,
              status: nextStatus,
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
        });
      },
    }),
    {
      name: "hotelpro-module4-recipes",
      storage: createJSONStorage(() => localStorage),
    }
  )
);
