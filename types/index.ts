export type PurchaseType = "Local" | "Import" | "Contract" | "Internal";
export type StockLevel = "In Stock" | "Low" | "Critical" | "Out of Stock";
export type UserRole =
  | "admin"
  | "manager"
  | "cashier"
  | "purchase_manager"
  | "store_manager"
  | "store_keeper"
  | "chef"
  | "kitchen_head"
  | "kitchen_floor"
  | "quality_staff"
  | "accounts"
  | "owner";

export * from "./procurement";
export * from "./stock";
export * from "./reorder";
export * from "./recipes";
export * from "./order-planning";

export interface Category {
  id: string;
  name: string;
  order: number;
  hidden: boolean;
  purchaseType: PurchaseType;
  reorderLevel: number;
  subCategories: SubCategory[];
}

export interface SubCategory {
  id: string;
  name: string;
  categoryId: string;
  order: number;
  hidden: boolean;
}

export interface PackVariant {
  id: string;
  brand: string;
  packSize: string;
  unit: string;
  factor: number; // relative to base unit
  lastCost: number;
  stock: number;
  percentageShare: number;
  vendor?: string;
}

export interface Item {
  id: string;
  name: string;
  sku: string;
  categoryId: string;
  subCategoryId: string;
  description?: string;
  imageUrl?: string;
  baseUnit: string;
  purchaseType: PurchaseType;
  stock: number;
  reorderLevel: number;
  lastCost: number;
  avgCost: number;
  packs: PackVariant[];
  vendors: string[];
  consumptionTrend: number[]; // last 12 months
  hidden: boolean;
  createdAt: string;
  updatedAt: string;
  tags?: string[];
}

export interface SuggestedItem {
  id: string;
  name: string;
  suggestedCategory: string;
  suggestedSubCategory: string;
  reason: string;
  status: "pending" | "accepted" | "skipped";
}

export interface MergeCandidate {
  id: string;
  itemA: Item;
  itemB: Item;
  similarity: number;
  reason: string;
  status: "pending" | "merged" | "skipped";
}

export interface PackFactorIssue {
  id: string;
  itemId: string;
  itemName: string;
  currentUnits: string[];
  suggestedBaseUnit: string;
  status: "pending" | "resolved";
}
