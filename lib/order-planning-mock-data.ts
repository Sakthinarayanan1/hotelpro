import { items as catalogueItems } from "@/lib/mock-data";
import type {
  CustomerOrder,
  OrderPlan,
  OrderWorkflowLog,
  UrgentStockRequest,
  WorkflowNotification,
} from "@/types/order-planning";

function cat(idx: number) {
  return catalogueItems[idx] ?? catalogueItems[0];
}

const bread = cat(53); // Steamed Soft Idli output item in recipe mock
const chicken = cat(40); // Butter Chicken output item
const jasmine = cat(1); // Hyderabadi Biryani output item
const salmon = cat(44); // Grilled Salmon output item
const rice = cat(0);
const butter = cat(21);

export const initialCustomerOrders: CustomerOrder[] = [
  {
    id: "ord-1",
    orderNumber: "ORD-0001",
    customerOrTable: "Banquet Hall A (Corporate Lunch)",
    outlet: "Banquet",
    priority: "High",
    requiredBy: "2026-12-04 18:30",
    items: [
      {
        id: "oi-1a",
        itemId: chicken.id,
        qty: 12,
        unit: "kg",
        specialInstructions: "Medium spice, extra butter finish",
        prepDetails: "Chafing dish service",
      },
      {
        id: "oi-1b",
        itemId: jasmine.id,
        qty: 15,
        unit: "kg",
        specialInstructions: "Serve with raita",
      },
    ],
    notes: "VIP corporate delegation dinner",
    status: "Submitted",
    createdBy: "Manager",
    createdByRole: "manager",
    createdAt: "2026-12-04T09:15:00.000Z",
  },
  {
    id: "ord-2",
    orderNumber: "ORD-0002",
    customerOrTable: "Table 14 & Table 18 (Breakfast)",
    outlet: "Main Kitchen",
    priority: "Normal",
    requiredBy: "2026-12-04 19:00",
    items: [
      {
        id: "oi-2a",
        itemId: bread.id,
        qty: 100,
        unit: "NOS",
        specialInstructions: "Extra soft, serve piping hot",
      },
    ],
    status: "Confirmed",
    createdBy: "Cashier",
    createdByRole: "cashier",
    createdAt: "2026-12-04T09:40:00.000Z",
  },
  {
    id: "ord-3",
    orderNumber: "ORD-0003",
    customerOrTable: "VIP Suite 402",
    outlet: "Outlet B",
    priority: "Urgent",
    requiredBy: "2026-12-04 17:45",
    items: [
      {
        id: "oi-3a",
        itemId: salmon.id,
        qty: 20,
        unit: "NOS",
        specialInstructions: "Skin crisp, medium-rare centre",
        prepDetails: "Plate individually",
      },
    ],
    status: "Planned",
    planId: "pln-1",
    createdBy: "Manager",
    createdByRole: "manager",
    createdAt: "2026-12-04T08:30:00.000Z",
  },
];

export const initialOrderPlans: OrderPlan[] = [
  {
    id: "pln-1",
    planNumber: "PLN-0001",
    orderIds: ["ord-3"],
    orderNumbers: ["ORD-0003"],
    priority: "Urgent",
    requiredBy: "2026-12-04 17:45",
    assignedStoreManager: "Store Manager",
    status: "Pending Stock Verification",
    requirements: [
      {
        id: "req-1a",
        itemId: salmon.id,
        requiredQty: 4,
        allocatedQty: 0,
        shortageQty: 0,
        unit: salmon.baseUnit,
        verified: false,
      },
      {
        id: "req-1b",
        itemId: butter.id,
        requiredQty: 0.4,
        allocatedQty: 0,
        shortageQty: 0,
        unit: butter.baseUnit,
        verified: false,
      },
    ],
    adminNotes: "Priority VIP dinner prep — verify salmon & butter availability.",
    createdBy: "Admin",
    createdAt: "2026-12-04T08:45:00.000Z",
  },
];

export const initialUrgentRequests: UrgentStockRequest[] = [
  {
    id: "usr-1",
    requestNumber: "USR-0001",
    planId: "pln-1",
    planNumber: "PLN-0001",
    itemId: rice.id,
    requiredQty: 15,
    availableQty: 5,
    shortageQty: 10,
    unit: rice.baseUnit,
    urgencyLevel: "Critical",
    reason: "Banquet rice bin depleted during morning prep",
    status: "Pending Store Manager",
    requestedBy: "Chef",
    requestedAt: "2026-12-04T10:15:00.000Z",
  },
];

export const initialWorkflowNotifications: WorkflowNotification[] = [
  {
    id: "wn-1",
    targetRoles: ["admin"],
    title: "New Customer Order ORD-0001",
    message: "Manager submitted ORD-0001 for Banquet Hall A (2 items).",
    link: "/orders/planning",
    read: false,
    createdAt: "2026-12-04T09:15:00.000Z",
  },
  {
    id: "wn-2",
    targetRoles: ["store_manager"],
    title: "Plan PLN-0001 Assigned",
    message: "Admin assigned PLN-0001 (Urgent) for stock verification.",
    link: "/orders/stock-verify",
    read: false,
    createdAt: "2026-12-04T08:45:00.000Z",
  },
  {
    id: "wn-3",
    targetRoles: ["store_manager", "admin"],
    title: "Urgent Stock Request USR-0001",
    message: `Chef requested 10 ${rice.baseUnit} of ${rice.name} urgently.`,
    link: "/orders/urgent-requests",
    read: false,
    createdAt: "2026-12-04T10:15:00.000Z",
  },
];

export const initialOrderWorkflowLogs: OrderWorkflowLog[] = [
  {
    id: "owl-1",
    entityNumber: "ORD-0003",
    action: "Order Planned",
    actor: "Admin",
    details: "Consolidated ORD-0003 into PLN-0001 and assigned to Store Manager.",
    createdAt: "2026-12-04T08:45:00.000Z",
  },
  {
    id: "owl-2",
    entityNumber: "USR-0001",
    action: "Urgent Request Raised",
    actor: "Chef",
    details: `Requested 10 ${rice.baseUnit} shortfall of ${rice.name}.`,
    createdAt: "2026-12-04T10:15:00.000Z",
  },
];
