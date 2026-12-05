import type { UserRole } from "@/types";
import type { ProcurementScreenId } from "@/types/procurement";
import type { StockScreenId } from "@/types/stock";
import type { RecipeScreenId } from "@/types/recipes";
import type { OrderPlanningScreenId } from "@/types/order-planning";

// ---------------------------------------------------------------------------
// Centralised Role-Based Access Control
//
// Single source of truth for screens, actions, navigation and route access.
// Consumed by the sidebar, the route guard, page components and the Zustand
// store mutations (the app's only write boundary). No component should carry
// its own role lists.
// ---------------------------------------------------------------------------

export type CatalogueScreenId =
  | "C1"
  | "C2"
  | "C3"
  | "C4"
  | "C5"
  | "C6"
  | "C7"
  | "C8";

export type ScreenId =
  | ProcurementScreenId
  | CatalogueScreenId
  | StockScreenId
  | RecipeScreenId
  | OrderPlanningScreenId;

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Admin",
  manager: "Manager",
  cashier: "Cashier",
  purchase_manager: "Purchase Manager",
  store_manager: "Store Manager",
  store_keeper: "Store Keeper",
  chef: "Chef",
  kitchen_head: "Kitchen Head",
  kitchen_floor: "Kitchen Floor",
  quality_staff: "Quality Staff",
  accounts: "Accounts",
  owner: "Owner",
};

// ---------------------------------------------------------------------------
// Screen permissions — the Users column of the requirement matrix
// ---------------------------------------------------------------------------

export const SCREEN_PERMISSIONS: Record<ScreenId, UserRole[]> = {
  // Module 1 · Catalogue
  C1: ["admin", "purchase_manager", "store_manager", "store_keeper"],
  C2: ["admin", "purchase_manager", "store_manager", "store_keeper"],
  C3: ["admin"],
  C4: ["admin", "purchase_manager"],
  C5: ["admin"],
  C6: ["admin", "purchase_manager"],
  C7: ["admin", "purchase_manager"],
  C8: ["admin"],

  // Module 2 · Purchase & Procurement
  P1: ["purchase_manager", "store_manager", "store_keeper"],
  P2: ["purchase_manager", "store_manager", "store_keeper"],
  P3: ["purchase_manager"],
  P4: ["store_keeper"], // Store (Floor) only
  P6: ["accounts"],
  P7: ["accounts"],
  P8: ["accounts"],
  P9: ["accounts", "owner"],
  P10: ["admin", "purchase_manager"],
  P11: ["purchase_manager", "owner"],
  P12: ["store_manager", "store_keeper"],
  P13: ["accounts"],
  P14: ["accounts"],
  P15: ["purchase_manager", "store_manager", "store_keeper", "admin", "owner"],

  // Purchase Order screens (not in the matrix) — required for receiving,
  // bill-on-PO and vendor/statement views. Owner is read-only.
  PO_LIST: ["purchase_manager", "store_manager", "store_keeper", "accounts", "owner"],
  PO_NEW: ["purchase_manager"],
  PO_DETAIL: ["purchase_manager", "store_manager", "store_keeper", "accounts", "owner"],

  // Module 3 · Stock & Store
  S1: ["store_manager", "store_keeper", "owner", "admin"],
  S2: ["store_manager", "store_keeper", "purchase_manager", "admin"],
  S3: ["store_manager", "store_keeper", "accounts", "admin"],
  S4: [
    "chef",
    "kitchen_head",
    "kitchen_floor",
    "store_keeper",
    "store_manager",
    "purchase_manager",
    "owner",
    "admin",
  ],
  S5: ["store_manager", "store_keeper", "owner", "admin"],
  S6: ["store_keeper", "admin"],
  S7: ["store_manager", "store_keeper", "purchase_manager", "admin"],
  S8: ["store_manager", "store_keeper", "admin"],
  S9: ["store_manager", "store_keeper", "accounts", "admin"],
  S10: ["store_manager", "store_keeper", "owner", "admin"],

  // Module 4 · Recipes & Production
  R1: ["admin", "owner", "kitchen_head"],
  R2: ["admin", "kitchen_head"],
  R3: ["admin", "kitchen_floor"],
  R4: ["admin", "kitchen_head"],
  R5: ["admin", "owner", "kitchen_head", "store_manager"],
  R6: ["admin", "kitchen_floor", "chef", "kitchen_head"],
  R7: ["admin", "quality_staff"],
  R8: [
    "admin",
    "kitchen_floor",
    "chef",
    "kitchen_head",
    "store_manager",
    "store_keeper",
  ],
  R9: ["admin", "owner", "kitchen_head", "quality_staff", "store_manager"],

  // Order Planning, Stock Allocation & Kitchen Workflow
  O1: ["admin", "manager", "cashier"],
  O2: ["admin"],
  O3: ["admin", "store_manager"],
  O4: ["admin", "chef"],
  O5: ["admin", "store_manager"],
};

export const SCREEN_LABELS: Record<ScreenId, string> = {
  C1: "C1 · Catalogue Browser",
  C2: "C2 · Item Detail",
  C3: "C3 · Product Editor",
  C4: "C4 · Add Item",
  C5: "C5 · Categories & Sub-categories",
  C6: "C6 · Pack Factor Queue",
  C7: "C7 · Suggested Additions",
  C8: "C8 · Merge Items",
  P1: "P1 · Purchase Requests",
  P2: "P2 · New Request",
  P3: "P3 · Request Detail & Quote",
  P4: "P4 · Receive Goods",
  P6: "P6 · Bill Register",
  P7: "P7 · Bill Detail & Approval",
  P8: "P8 · Record Payment",
  P9: "P9 · Vendor List & Statement",
  P10: "P10 · Vendor Master",
  P11: "P11 · Price Watch",
  P12: "P12 · Direct Stock-In",
  P13: "P13 · Duplicate Bill Review",
  P14: "P14 · Credit Note & Refund",
  P15: "Reorder Request Detail",
  PO_LIST: "Purchase Orders",
  PO_NEW: "Create Purchase Order",
  PO_DETAIL: "Purchase Order Detail",
  S1: "S1 · Stock Visibility",
  S2: "S2 · Product Detail",
  S3: "S3 · Stock Ledger",
  S4: "S4 · Issue Stock",
  S5: "S5 · Stock Adjustment",
  S6: "S6 · Physical Count Sheet",
  S7: "S7 · Reorder & Low Stock",
  S8: "S8 · Reusable Item Audit",
  S9: "S9 · Negative Stock Worklist",
  S10: "S10 · Slow & Stuck Stock",
  R1: "R1 · Recipe List",
  R2: "R2 · Recipe Editor",
  R3: "R3 · SOP View",
  R4: "R4 · Scale-up Trials",
  R5: "R5 · Production Plan",
  R6: "R6 · Production Batch",
  R7: "R7 · Batch Quality Check",
  R8: "R8 · Finished & Semi-Prepared Stock",
  R9: "R9 · Batch History & Variance",
  O1: "O1 · Create & Track Orders",
  O2: "O2 · Admin Order Planning",
  O3: "O3 · Store Stock Verification",
  O4: "O4 · Chef Kitchen Processing",
  O5: "O5 · Urgent Replenishment",
};

export function canViewScreen(role: UserRole, screen: ScreenId): boolean {
  return SCREEN_PERMISSIONS[screen].includes(role);
}

export function allowedRolesLabel(screen: ScreenId): string {
  return SCREEN_PERMISSIONS[screen].map((r) => ROLE_LABELS[r]).join(", ");
}

export function hasAnyScreen(role: UserRole): boolean {
  return (Object.keys(SCREEN_PERMISSIONS) as ScreenId[]).some((screen) =>
    canViewScreen(role, screen)
  );
}

// ---------------------------------------------------------------------------
// Action permissions
// ---------------------------------------------------------------------------

export type PermissionAction =
  | "catalogue.addItem"
  | "catalogue.editProduct"
  | "catalogue.manageCategories"
  | "catalogue.resolvePackFactor"
  | "catalogue.reviewSuggestions"
  | "catalogue.mergeItems"
  | "pr.create"
  | "pr.review"
  | "pr.submitQuote"
  | "po.create"
  | "po.place"
  | "goods.receive"
  | "goods.recordDamage"
  | "stockIn.direct"
  | "bill.create"
  | "bill.approve"
  | "payment.record"
  | "duplicate.manage"
  | "creditNote.manage"
  | "vendor.manage"
  | "vendor.viewStatement"
  | "priceWatch.view"
  | "reorder.setLevel"
  | "reorder.raiseRequest"
  | "reorder.review"
  | "stockIssue.request"
  | "stockIssue.review"
  | "stockIssue.issue"
  | "stockIssue.directIssue"
  | "users.manage"
  | "recipe.edit"
  | "recipe.approve"
  | "production.plan"
  | "production.verifyStock"
  | "sales.record"
  | "forecast.calendar"
  | "production.execute"
  | "production.assignChef"
  | "production.distribute"
  | "quality.inspect"
  | "semiPrepared.consume"
  | "order.create"
  | "order.plan"
  | "order.verifyStock"
  | "order.cook"
  | "order.urgentReplenish";

export const ACTION_PERMISSIONS: Record<PermissionAction, UserRole[]> = {
  "catalogue.addItem": ["admin", "purchase_manager"],
  "catalogue.editProduct": ["admin"],
  "catalogue.manageCategories": ["admin"],
  "catalogue.resolvePackFactor": ["admin", "purchase_manager"],
  "catalogue.reviewSuggestions": ["admin", "purchase_manager"],
  "catalogue.mergeItems": ["admin"],

  "pr.create": ["admin", "purchase_manager", "store_manager", "store_keeper"],
  "pr.review": ["purchase_manager"],
  "pr.submitQuote": ["purchase_manager"],
  "po.create": ["purchase_manager"],
  "po.place": ["purchase_manager"],
  "goods.receive": ["store_keeper"],
  "goods.recordDamage": ["store_keeper"],
  "stockIn.direct": ["store_manager", "store_keeper"],

  "bill.create": ["accounts"],
  "bill.approve": ["accounts"],
  "payment.record": ["accounts"],
  "duplicate.manage": ["accounts"],
  "creditNote.manage": ["accounts"],

  "vendor.manage": ["admin", "purchase_manager"],
  "vendor.viewStatement": ["accounts", "owner"],
  "priceWatch.view": ["purchase_manager", "owner"],
  "reorder.setLevel": ["store_manager", "store_keeper", "admin"],
  "reorder.raiseRequest": ["store_manager", "store_keeper", "admin"],
  "reorder.review": ["purchase_manager"],
  "stockIssue.request": [
    "chef",
    "kitchen_head",
    "kitchen_floor",
    "store_keeper",
    "store_manager",
    "admin",
  ],
  "stockIssue.review": ["store_keeper", "store_manager", "admin"],
  "stockIssue.issue": ["store_keeper", "store_manager", "admin"],
  "stockIssue.directIssue": ["store_keeper", "store_manager", "admin"],
  "users.manage": ["admin"],
  "recipe.edit": ["admin", "kitchen_head"],
  "recipe.approve": ["admin", "kitchen_head"],
  "production.plan": ["admin", "kitchen_head"],
  "production.verifyStock": ["admin", "store_manager"],
  "sales.record": ["admin"],
  "forecast.calendar": ["admin"],
  "production.execute": ["admin", "kitchen_floor", "chef", "kitchen_head"],
  "production.assignChef": ["admin", "kitchen_head"],
  "production.distribute": [
    "admin",
    "kitchen_floor",
    "store_keeper",
    "store_manager",
  ],
  "quality.inspect": ["admin", "quality_staff"],
  "semiPrepared.consume": ["admin", "kitchen_floor"],
  "order.create": ["admin", "manager", "cashier"],
  "order.plan": ["admin"],
  "order.verifyStock": ["admin", "store_manager"],
  "order.cook": ["admin", "chef"],
  "order.urgentReplenish": ["admin", "store_manager"],
};

export const PERMISSION_LABELS: Record<PermissionAction, string> = {
  "catalogue.addItem": "add items to the catalogue",
  "catalogue.editProduct": "edit catalogue products",
  "catalogue.manageCategories": "manage categories and sub-categories",
  "catalogue.resolvePackFactor": "resolve pack factors",
  "catalogue.reviewSuggestions": "review suggested additions",
  "catalogue.mergeItems": "merge duplicate items",
  "pr.create": "create purchase requests",
  "pr.review": "review requisitions",
  "pr.submitQuote": "submit vendor quotations",
  "po.create": "create purchase orders",
  "po.place": "place purchase orders",
  "goods.receive": "receive goods",
  "goods.recordDamage": "record damaged goods",
  "stockIn.direct": "record direct stock-in",
  "bill.create": "create vendor bills",
  "bill.approve": "approve or cancel vendor bills",
  "payment.record": "record vendor payments",
  "duplicate.manage": "review duplicate bills",
  "creditNote.manage": "manage credit notes and refunds",
  "vendor.manage": "manage vendor master data",
  "vendor.viewStatement": "view vendor statements",
  "priceWatch.view": "view price watch",
  "reorder.setLevel": "set reorder levels",
  "reorder.raiseRequest": "raise replenishment requests",
  "reorder.review": "review replenishment requests",
  "stockIssue.request": "raise stock issue and transfer requests",
  "stockIssue.review": "review and approve stock requests",
  "stockIssue.issue": "issue and transfer stock",
  "stockIssue.directIssue": "record direct stock issues",
  "users.manage": "manage users and role permissions",
  "recipe.edit": "create and edit recipes",
  "recipe.approve": "approve recipe versions after trials",
  "production.plan": "generate production plans and batches",
  "production.verifyStock": "verify and allocate ingredients for production plans",
  "sales.record": "record and correct outlet sales history",
  "forecast.calendar": "configure holidays, festivals and local demand events",
  "production.execute": "execute production batches and SOPs",
  "production.assignChef": "assign batches to kitchen chefs",
  "production.distribute": "distribute approved finished goods to outlets",
  "quality.inspect": "inspect and pass/reject production batches",
  "semiPrepared.consume": "consume semi-prepared stock",
  "order.create": "create and submit customer orders",
  "order.plan": "consolidate orders and assign plans",
  "order.verifyStock": "verify and allocate store stock for order plans",
  "order.cook": "accept plans, cook orders, and raise urgent stock requests",
  "order.urgentReplenish": "resolve urgent stock requests via transfer, issue, or purchase",
};

export function canPerform(role: UserRole, action: PermissionAction): boolean {
  return ACTION_PERMISSIONS[action].includes(role);
}

// ---------------------------------------------------------------------------
// Route ↔ screen mapping (including dynamic segments)
// ---------------------------------------------------------------------------

export function screenForPath(pathname: string): ScreenId | null {
  const path = pathname.replace(/\/+$/, "") || "/";

  if (path === "/") return "C1";
  if (path === "/add-item") return "C4";
  if (path === "/categories") return "C5";
  if (path === "/pack-factor") return "C6";
  if (path === "/suggested") return "C7";
  if (path === "/merge") return "C8";
  if (path.startsWith("/item/")) return "C2";
  if (path.startsWith("/edit/")) return "C3";

  if (path === "/procurement/requests") return "P1";
  if (path === "/procurement/requests/new") return "P2";
  if (path.startsWith("/procurement/requests/")) return "P3";

  if (path === "/procurement/orders") return "PO_LIST";
  if (path === "/procurement/orders/new") return "PO_NEW";
  if (path.startsWith("/procurement/orders/")) return "PO_DETAIL";

  if (path === "/procurement/receive" || path.startsWith("/procurement/receive/")) {
    return "P4";
  }
  if (path === "/procurement/direct-stock-in") return "P12";

  if (path === "/procurement/bills") return "P6";
  if (path.startsWith("/procurement/bills/")) return "P7";
  if (path === "/procurement/payments") return "P8";

  if (path === "/procurement/vendors/statements" || path.startsWith("/procurement/vendors/statements/")) {
    return "P9";
  }
  if (path === "/procurement/vendors") return "P10";
  if (path === "/procurement/price-watch") return "P11";
  if (path === "/procurement/duplicate-bills") return "P13";
  if (path === "/procurement/credit-notes") return "P14";
  if (path.startsWith("/procurement/reorder/")) return "P15";

  if (path === "/stock" || path === "/stock/visibility") return "S1";
  if (path.startsWith("/stock/visibility/")) return "S1";
  if (path.startsWith("/stock/products/")) return "S2";
  if (path === "/stock/ledger") return "S3";
  if (path === "/stock/issue") return "S4";
  if (path === "/stock/adjustment") return "S5";
  if (path === "/stock/physical-count") return "S6";
  if (path === "/stock/reorder") return "S7";
  if (path === "/stock/reusable") return "S8";
  if (path === "/stock/negative") return "S9";
  if (path === "/stock/slow") return "S10";

  if (path === "/recipes") return "R1";
  if (path === "/recipes/new") return "R2";
  if (path === "/recipes/trials") return "R4";
  if (path.endsWith("/sop") && path.startsWith("/recipes/")) return "R3";
  if (path.startsWith("/recipes/")) return "R2";

  if (path === "/production/plan" || path === "/production/forecast") return "R5";
  if (path === "/production/batches" || path.startsWith("/production/batches/")) return "R6";
  if (path === "/production/quality") return "R7";
  if (path === "/production/semi-prepared") return "R8";
  if (path === "/production/history") return "R9";

  if (path === "/orders/create") return "O1";
  if (path === "/orders/planning") return "O2";
  if (path === "/orders/stock-verify") return "O3";
  if (path === "/orders/kitchen") return "O4";
  if (path === "/orders/urgent-requests") return "O5";

  return null;
}

// ---------------------------------------------------------------------------
// Landing page per role — always a screen the role may open, except Chef who
// has no screens assigned at all.
// ---------------------------------------------------------------------------

const DEFAULT_ROUTES: Record<UserRole, string> = {
  admin: "/",
  manager: "/orders/create",
  cashier: "/orders/create",
  purchase_manager: "/",
  store_manager: "/orders/stock-verify",
  store_keeper: "/procurement/requests",
  accounts: "/procurement/bills",
  owner: "/procurement/vendors/statements",
  chef: "/orders/kitchen",
  kitchen_head: "/recipes",
  kitchen_floor: "/production/batches",
  quality_staff: "/production/quality",
};

export function defaultRouteForRole(role: UserRole): string {
  return DEFAULT_ROUTES[role];
}
