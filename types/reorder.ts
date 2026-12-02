import type { UserRole } from "./index";

export type ReplenishmentStatus =
  | "Pending Review"
  | "Under Review"
  | "Vendor Selection"
  | "Partially Ordered"
  | "Fully Ordered"
  | "Rejected";

export type ReplenishmentItemStatus = "Pending" | "Approved" | "Rejected";

export type ReorderPriority = "Normal" | "Urgent";

export interface ReplenishmentRequestItem {
  id: string;
  itemId: string;
  packId: string;
  /** Requested quantity in the product's base unit */
  requestedQty: number;
  /** Original store request, preserved after a Purchase Manager edits the qty */
  originalRequestedQty?: number;
  /** Same quantity expressed in purchase packs (rounded up) */
  requestedPacks: number;
  /** Approved quantity in base units — used when creating POs */
  approvedQty?: number;
  /** Stock snapshot at the moment the request was raised */
  currentStockAtRequest: number;
  reorderLevelAtRequest: number;
  dailyConsumptionAtRequest: number;
  preferredVendorId?: string;
  /** Vendor chosen by the Purchase Manager while reviewing */
  assignedVendorId?: string;
  status: ReplenishmentItemStatus;
  rejectionReason?: string;
  remarks?: string;
  lastQuantityChange?: {
    oldQty: number;
    newQty: number;
    reason: string;
    by: string;
    at: string;
  };
  /** Populated once the item is transferred to a Purchase Order */
  orderedQty?: number;
  orderedPacks?: number;
  poId?: string;
  poCode?: string;
}

export interface ReorderAuditEntry {
  id: string;
  action: string;
  detail: string;
  actor: string;
  createdAt: string;
}

export interface ReorderNotification {
  id: string;
  requestId: string;
  requestCode: string;
  message: string;
  /** Role that raised the request — the person who should be notified */
  audienceRole: UserRole;
  createdAt: string;
  read: boolean;
}

export interface ReplenishmentRequest {
  id: string;
  /** Human readable request ID, e.g. REQ-1025 */
  code: string;
  items: ReplenishmentRequestItem[];
  requestedBy: string;
  requestedByRole: UserRole;
  /** Store / outlet the replenishment is requested for */
  store: string;
  priority: ReorderPriority;
  requestedDate: string; // YYYY-MM-DD
  requestedAt: string; // ISO timestamp
  status: ReplenishmentStatus;
  /** Requester notes captured when the request was raised */
  notes?: string;
  /** Purchase Manager remarks for the whole request */
  reviewRemarks?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  /** Procurement requisition created when the request was converted */
  requisitionId?: string;
  requisitionCode?: string;
  purchaseOrderIds?: string[];
  purchaseOrderCodes?: string[];
  audit: ReorderAuditEntry[];
}
