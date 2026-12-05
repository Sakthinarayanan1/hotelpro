import type { UserRole } from "./index";
import type { MealPeriod } from "./sales";

export type OrderPlanningScreenId = "O1" | "O2" | "O3" | "O4" | "O5";

export type CustomerOrderStatus =
  | "Submitted"
  | "Confirmed"
  | "Planned"
  | "Stock Verified"
  | "In Kitchen"
  | "On Hold – Stock Shortage"
  | "Completed"
  | "Cancelled";

export type OrderPriority = "Normal" | "High" | "Urgent";

export interface CustomerOrderItem {
  id: string;
  itemId: string; // Catalogue item (or recipe output item)
  qty: number;
  unit: string;
  specialInstructions?: string;
  prepDetails?: string;
  mealPeriod?: MealPeriod;
}

export interface CustomerOrder {
  id: string;
  orderNumber: string; // ORD-0001
  customerOrTable: string; // e.g., "Table 12 / Banquet Hall A"
  outlet: "Main Kitchen" | "Outlet A" | "Outlet B" | "Banquet";
  orderType?: "Table" | "Event";
  eventName?: string;
  eventDate?: string;
  guestCount?: number;
  priority: OrderPriority;
  requiredBy: string; // YYYY-MM-DD HH:mm
  items: CustomerOrderItem[];
  notes?: string;
  status: CustomerOrderStatus;
  planId?: string;
  /** Production plan (R5) linked to this order for order-based production. */
  productionPlanId?: string;
  createdBy: string;
  createdByRole: UserRole;
  createdAt: string;
}

export type OrderPlanStatus =
  | "Pending Stock Verification"
  | "Stock Verified"
  | "Shortage Flagged"
  | "Assigned to Chef"
  | "Accepted"
  | "Preparing"
  | "On Hold – Stock Shortage"
  | "Completed";

export interface PlanIngredientRequirement {
  id: string;
  itemId: string;
  requiredQty: number;
  allocatedQty: number;
  shortageQty: number;
  /** Quantity already handed to the kitchen (urgent issue / replenishment), deducted at issue time. */
  issuedQty?: number;
  unit: string;
  verified: boolean;
}

export interface OrderPlan {
  id: string;
  planNumber: string; // PLN-0001
  orderIds: string[];
  orderNumbers: string[];
  priority: OrderPriority;
  requiredBy: string;
  assignedStoreManager: string;
  assignedChef?: string;
  status: OrderPlanStatus;
  requirements: PlanIngredientRequirement[];
  adminNotes?: string;
  storeNotes?: string;
  chefNotes?: string;
  createdBy: string;
  createdAt: string;
  verifiedAt?: string;
  completedAt?: string;
}

export type UrgentRequestStatus =
  | "Pending Store Manager"
  | "Transferred from Other Store"
  | "Issued from Store"
  | "Purchase Requested"
  | "Fulfilled";

export interface UrgentStockRequest {
  id: string;
  requestNumber: string; // USR-0001
  planId: string;
  planNumber: string;
  itemId: string;
  requiredQty: number;
  availableQty: number;
  shortageQty: number;
  unit: string;
  urgencyLevel: "High" | "Critical";
  reason: string;
  status: UrgentRequestStatus;
  resolutionNotes?: string;
  linkedPrCode?: string;
  requestedBy: string;
  requestedAt: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

export interface WorkflowNotification {
  id: string;
  targetRoles: UserRole[];
  title: string;
  message: string;
  link?: string;
  read: boolean;
  createdAt: string;
}

export interface OrderWorkflowLog {
  id: string;
  entityNumber: string;
  action: string;
  actor: string;
  details: string;
  createdAt: string;
}
