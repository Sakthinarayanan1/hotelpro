import type { MealPeriod } from "./sales";

export type RecipeScreenId =
  | "R1"
  | "R2"
  | "R3"
  | "R4"
  | "R5"
  | "R6"
  | "R7"
  | "R8"
  | "R9";

export type RecipeStatus = "Draft" | "Trial" | "Approved" | "Retired";
export type RecipeOutputUnit = "kg" | "NOS";
export type RecipeOutputType = "Finished Dish" | "Semi-Prepared";

export type IngredientScalingRule =
  | "Batch-based"
  | "Fixed"
  | "Taste-adjusted";

export type IngredientPriceBasis =
  | "Item Average Cost"
  | "Exact Brand Cost"
  | "Selected Pack Cost";

export interface RecipeIngredient {
  id: string;
  itemId: string; // Catalogue item ID (or semi-prepared link)
  packId?: string;
  brand?: string;
  standardQty: number; // in item baseUnit
  unit: string;
  scalingRule: IngredientScalingRule;
  lossPct: number;
  priceBasis: IngredientPriceBasis;
  unitCost: number; // INR per baseUnit
  critical: boolean;
  isSemiPrepared?: boolean;
}

export interface RecipeOtherCost {
  id: string;
  label: string;
  category: "Fuel / Gas" | "Labour" | "Packaging" | "Other";
  amount: number; // INR per standard batch
  labourMinutes?: number;
}

export interface SopStep {
  id: string;
  stepNumber: number;
  instruction: string;
  equipment: string;
  timeMinutes: number;
  temperatureC?: number;
  controlPoint: boolean;
  limitSpec?: string;
  correctionInstructions?: string;
}

export interface QualitySpec {
  taste: number; // 1-5
  salt: number; // 1-5
  spice: number; // 1-5
  texture: number; // 1-5
  colour: number; // 1-5
  aroma: number; // 1-5
  expectedWeightPerUnit: number; // grams or kg
  coreTempC: number;
  dispatchTempC: number;
}

export interface RecipeVersion {
  id: string;
  recipeId: string;
  versionNumber: number; // 1, 2, 3...
  status: RecipeStatus;
  outputQty: number;
  outputUnit: RecipeOutputUnit;
  expectedYieldPct: number;
  shelfLifeHours: number;
  storageInstructions: string;
  ingredients: RecipeIngredient[];
  otherCosts: RecipeOtherCost[];
  sopSteps: SopStep[];
  qualitySpec: QualitySpec;
  approvedBy?: string;
  approvedAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  notes?: string;
}

export interface Recipe {
  id: string;
  code: string; // RCP-0001
  name: string;
  category: string; // Breakfast, Gravy & Curries, Rice & Biryani, Bakery, Chutney & Condiments, etc.
  outputItemId: string; // Module 1 Catalogue Item ID
  outputType: RecipeOutputType;
  owner: string;
  activeVersionId: string;
  versions: RecipeVersion[];
  updatedAt: string;
}

export type TrialSize = "Small Trial" | "Pilot Batch" | "Full-Size Batch";

export interface ScaleUpTrial {
  id: string;
  recipeId: string;
  versionId: string;
  versionNumber: number;
  trialCode: string; // TRL-0001
  trialSize: TrialSize;
  trialQty: number;
  outputUnit: RecipeOutputUnit;
  expectedYieldPct: number;
  actualYieldPct: number;
  actualCost: number;
  timeTakenMinutes: number;
  qualityScoreAvg: number; // 1-5
  passed: boolean;
  remarks: string;
  recordedBy: string;
  recordedAt: string;
}

export type ProductionOutlet = "Main Kitchen" | "Outlet A" | "Outlet B" | "Banquet";

export interface OutletDemand {
  id: string;
  date: string; // YYYY-MM-DD
  outlet: ProductionOutlet;
  outputItemId: string;
  requestedQty: number;
  unit: RecipeOutputUnit;
  notes?: string;
  updatedBy?: string;
  updatedAt?: string;
}

// ---------------------------------------------------------------------------
// Dual-source production engine (Daily Demand + Special Order)
// ---------------------------------------------------------------------------

export type ProductionSourceType =
  | "DAILY_PRODUCTION"
  | "EVENT_PRODUCTION"
  /** Legacy values kept so plans saved before the source rename still render. */
  | "Daily Demand"
  | "Special Order";

export type ProductionPlanStatus =
  | "Pending Stock Verification"
  | "Stock Verified"
  | "Shortage Flagged"
  | "Batches Created"
  | "Completed";

export interface ProductionPlanOutletQty {
  outlet: string;
  qty: number;
}

export interface ProductionPlanOutputLine {
  id: string;
  recipeId?: string;
  outputItemId: string;
  itemName: string;
  /** Approved recipe name, which is clearer than the stock output item label. */
  recipeName?: string;
  unit: RecipeOutputUnit;
  demandQty: number;
  availableFinishedQty: number;
  availableSemiPreparedQty: number;
  netQty: number;
  outlets: ProductionPlanOutletQty[];
  orderRefs: string[];
  mealPeriod?: MealPeriod;
  /** Forecast context retained on the official plan for audit. */
  historicalAverage?: number;
  aiForecastQty?: number;
  adminAdjustmentReason?: string;
  recipeMissing: boolean;
  recipeCode?: string;
  recipeVersion?: number;
}

export interface ProductionPlanIngredient {
  id: string;
  itemId: string;
  requiredQty: number;
  availableQty: number;
  allocatedQty: number;
  shortageQty: number;
  unit: string;
  isSemiPrepared: boolean;
  usedBy: string[];
  verified: boolean;
}

export interface ProductionPlan {
  id: string;
  planNumber: string; // PPN-0001
  planDate: string; // YYYY-MM-DD
  sourceType: ProductionSourceType;
  mealPeriod?: MealPeriod;
  forecastGeneratedAt?: string;
  sourceRefIds: string[]; // order IDs, or DAILY-<date>
  sourceRefLabels: string[]; // order numbers, or outlets
  requiredBy?: string;
  status: ProductionPlanStatus;
  outputLines: ProductionPlanOutputLine[];
  ingredients: ProductionPlanIngredient[];
  purchaseRequestCode?: string;
  storeNotes?: string;
  verifiedAt?: string;
  createdBy: string;
  createdAt: string;
}

export interface FinishedGoodsStock {
  itemId: string;
  qty: number;
  updatedAt: string;
}

export type ProductionMaterialRequestStatus =
  | "Pending Store Manager"
  | "Issued from Store"
  | "Transferred from Outlet"
  | "Purchase Requested"
  | "Fulfilled";

export interface ProductionMaterialRequest {
  id: string;
  requestNumber: string; // PMR-0001
  batchId: string;
  batchNumber: string;
  productionPlanId?: string;
  productionPlanNumber?: string;
  itemId: string;
  requiredQty: number;
  availableQty: number;
  shortageQty: number;
  unit: string;
  reason: string;
  status: ProductionMaterialRequestStatus;
  linkedPrCode?: string;
  resolutionNotes?: string;
  requestedBy: string;
  requestedAt: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

export interface BatchDistribution {
  id: string;
  outlet: string;
  qty: number;
  receivedQty: number;
  unit: RecipeOutputUnit;
  distributedAt: string;
  distributedBy: string;
  notes?: string;
}

export type ProductionBatchStatus =
  | "Planned"
  | "Ready"
  | "In Progress"
  | "On Hold"
  | "Awaiting Quality Check"
  | "Passed"
  | "Adjustment Required"
  | "Rejected"
  | "Completed";

export interface BatchIngredientUsage {
  ingredientId: string;
  itemId: string;
  standardQty: number;
  actualQty: number;
  unit: string;
  unitCost: number;
  actualUnitCost: number;
  isSemiPrepared?: boolean;
  semiPreparedBatchId?: string;
}

export interface BatchWastage {
  id: string;
  qty: number;
  unit: string;
  reason: string;
  recordedAt: string;
}

export interface QualityInspection {
  id: string;
  batchId: string;
  inspectedBy: string;
  inspectedAt: string;
  taste: number;
  salt: number;
  spice: number;
  texture: number;
  colour: number;
  aroma: number;
  weightPerUnit: number;
  coreTempC: number;
  dispatchTempC: number;
  overallScore: number;
  decision: "Pass" | "Adjust and Recheck" | "Reject";
  remarks: string;
  /** Accepted quantity released to finished stock (defaults to actual output). */
  acceptedQty?: number;
  /** Rejected quantity logged against the batch. */
  rejectedQty?: number;
  /** Wastage recorded during inspection. */
  wastageQty?: number;
}

export interface ProductionBatch {
  id: string;
  batchNumber: string; // BCH-2026-0001
  recipeId: string;
  versionId: string;
  versionNumber: number;
  outlet: string;
  plannedDate: string;
  plannedQty: number;
  actualOutputQty: number;
  acceptedQty?: number;
  outputUnit: RecipeOutputUnit;
  status: ProductionBatchStatus;
  sourceType?: ProductionSourceType;
  mealPeriod?: MealPeriod;
  sourceRefId?: string;
  sourceRefLabel?: string;
  productionPlanId?: string;
  productionPlanNumber?: string;
  assignedChef?: string;
  onHoldReason?: string;
  /** Chef confirms the issued ingredients before cooking may start. */
  ingredientsVerified?: boolean;
  ingredientsVerifiedBy?: string;
  ingredientsVerifiedAt?: string;
  /** Materials already deducted when the batch started — prevents double deduction. */
  stockIssued?: boolean;
  /** Accepted output already posted to finished stock — prevents double posting. */
  stockPosted?: boolean;
  /** Material already issued to the kitchen for this batch (urgent replenishment). */
  issuedMaterials?: { itemId: string; qty: number; unit: string }[];
  distributions?: BatchDistribution[];
  ingredientUsages: BatchIngredientUsage[];
  wastages: BatchWastage[];
  sopProgress: {
    currentStep: number;
    completedStepIds: string[];
    temperatures: Record<string, number>;
    offlineMode: boolean;
  };
  startTime?: string;
  endTime?: string;
  staffName?: string;
  actualLabourMinutes: number;
  standardCost: number;
  actualCost: number;
  inspections: QualityInspection[];
  createdAt: string;
}

export type SemiPreparedStatus =
  | "Fresh"
  | "Near Expiry"
  | "Expired"
  | "Fully Consumed";

export interface SemiPreparedConsumptionLog {
  id: string;
  batchNumberUsedIn: string;
  qtyConsumed: number;
  consumedAt: string;
  consumedBy: string;
}

export interface SemiPreparedBatch {
  id: string;
  itemId: string;
  recipeId?: string;
  batchNumber: string; // SPB-0001
  preparedQty: number;
  consumedQty: number;
  unit: RecipeOutputUnit;
  prepDate: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  shelfLifeHours: number;
  storageLocation: string;
  consumptionLogs: SemiPreparedConsumptionLog[];
}
