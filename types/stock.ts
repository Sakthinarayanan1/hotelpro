export type StockOutlet = "Main Store" | "Outlet A" | "Outlet B";

export type StockStatus = "In Stock" | "Low" | "Critical" | "Out of Stock" | "Negative";

export type IssuePurpose = "Kitchen Use" | "Wastage" | "Transfer to Outlet";

export type AdjustmentReason =
  | "Physical Count Correction"
  | "Damage"
  | "Stock Loss"
  | "Expired Items"
  | "Opening Balance Correction"
  | "Other";

export type LedgerTxnType =
  | "Stock In"
  | "Stock Out"
  | "Adjustment"
  | "Transfer In"
  | "Transfer Out"
  | "Opening Balance"
  | "Reversal";

export interface StockItem {
  itemId: string;
  storeStock: number; // base units
  outletStock: Record<StockOutlet, number>;
  avgCost: number; // INR per base unit
  reorderLevel: number; // base units
  dailyConsumption: number; // base units per day
  lastPurchaseDate: string; // YYYY-MM-DD
  lastIssueDate: string;
  lastMovementDate: string;
  firstNegativeDate?: string;
  negativeCause?: string;
  // reusable tracking
  isReusable?: boolean;
}

export interface LedgerEntry {
  id: string;
  itemId: string;
  date: string; // YYYY-MM-DD
  /** Time of day (HH:MM) — used for chronological ordering and Date & Time display */
  time?: string;
  docNumber: string;
  type: LedgerTxnType;
  description: string;
  qtyIn: number;
  qtyOut: number;
  unitPrice: number;
  runningBalance: number;
  link?: string;
  /** Location whose stock this movement changes */
  location?: StockOutlet;
  /** Source document (PO, requisition, count sheet, transfer request) */
  reference?: string;
  /** Movement source label shown in the Stock IN / OUT tables */
  source?: string;
  /** Person who recorded the movement */
  user?: string;
  /** Person who approved the movement, when approval applies */
  approvedBy?: string;
  remarks?: string;
  /** Receiving outlet for internal stock transfers */
  destination?: StockOutlet;
}

export interface StockIssueLine {
  itemId: string;
  packId: string;
  available: number;
  qty: number;
  unit: string;
}

export interface StockIssue {
  id: string;
  issueNumber: string;
  date: string;
  requestedBy: string;
  department: string;
  purpose: IssuePurpose;
  destinationOutlet?: StockOutlet;
  lines: StockIssueLine[];
  remarks?: string;
  createdAt: string;
}

export interface StockAdjustment {
  id: string;
  date: string;
  itemId: string;
  bookStock: number;
  actualStock: number;
  difference: number;
  adjustmentValue: number;
  reason: AdjustmentReason;
  remarks?: string;
  createdAt: string;
}

export interface PhysicalCountLine {
  itemId: string;
  expected: number;
  actual: number | null;
  counted: boolean;
  remarks?: string;
}

export interface PhysicalCount {
  id: string;
  cutOffDate: string;
  lines: PhysicalCountLine[];
  status: "Draft" | "Submitted";
  createdAt: string;
}

export interface ReusableItem {
  itemId: string;
  total: number;
  available: number;
  inUse: number;
  damaged: number;
  lost: number;
  lastCount: string;
  auditHistory: { id: string; date: string; action: string; qty: number; reason?: string }[];
}

export type StockScreenId =
  | "S1"
  | "S2"
  | "S3"
  | "S4"
  | "S5"
  | "S6"
  | "S7"
  | "S8"
  | "S9"
  | "S10";

export const STOCK_OUTLETS: StockOutlet[] = ["Main Store", "Outlet A", "Outlet B"];

export const ISSUE_PURPOSES: IssuePurpose[] = [
  "Kitchen Use",
  "Wastage",
  "Transfer to Outlet",
];

export const ADJUSTMENT_REASONS: AdjustmentReason[] = [
  "Physical Count Correction",
  "Damage",
  "Stock Loss",
  "Expired Items",
  "Opening Balance Correction",
  "Other",
];

// ---------------------------------------------------------------------------
// S4 · Request-driven stock issue & internal transfer workflow
// ---------------------------------------------------------------------------

export type StockRequestType =
  | "Kitchen Stock Request"
  | "Department Stock Request"
  | "Store-to-Store Transfer Request";

export type StockRequestPriority = "Low" | "Normal" | "Urgent";

export type StockRequestStatus =
  | "Pending"
  | "Under Review"
  | "Approved"
  | "Partially Approved"
  | "Partially Issued"
  | "Issued"
  | "Transferred"
  | "Rejected";

export type StockRequestItemStatus =
  | "Pending"
  | "Approved"
  | "Partially Approved"
  | "Rejected"
  | "Issued";

export type StockIssuePurpose =
  | "Kitchen Consumption"
  | "Housekeeping Use"
  | "Maintenance"
  | "Wastage"
  | "Outlet Replenishment"
  | "Other";

export interface StockRequestItem {
  id: string;
  itemId: string;
  requestedQty: number;
  approvedQty: number;
  issuedQty: number;
  unit: string;
  status: StockRequestItemStatus;
  rejectionReason?: string;
  remarks?: string;
}

export interface StockRequestAuditEntry {
  id: string;
  at: string;
  by: string;
  role: string;
  action: string;
  details?: string;
}

export interface StockRequest {
  id: string;
  code: string;
  requestedBy: string;
  requesterRole: string;
  department: string;
  type: StockRequestType;
  sourceStore: StockOutlet;
  destinationStore?: StockOutlet;
  priority: StockRequestPriority;
  status: StockRequestStatus;
  requestDate: string;
  requiredDate: string;
  purpose: StockIssuePurpose;
  notes?: string;
  items: StockRequestItem[];
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  issueNumber?: string;
  transferNumber?: string;
  auditTrail: StockRequestAuditEntry[];
  createdAt: string;
}

export type StockTransactionType = "Issue" | "Transfer" | "Direct Issue";

export interface StockTransactionLine {
  itemId: string;
  qty: number;
  unit: string;
  fromStore: StockOutlet;
  toStore?: StockOutlet;
}

export interface StockTransaction {
  id: string;
  code: string;
  type: StockTransactionType;
  fromStore: StockOutlet;
  toStoreOrDepartment: string;
  department?: string;
  purpose: string;
  lines: StockTransactionLine[];
  requestId?: string;
  requestCode?: string;
  createdBy: string;
  createdByRole: string;
  createdAt: string;
  status: "Completed";
  remarks?: string;
}
