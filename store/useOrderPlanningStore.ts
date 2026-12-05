"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { ROLE_LABELS } from "@/lib/permissions";
import { round2 } from "@/lib/procurement-utils";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useRecipeStore } from "@/store/useRecipeStore";
import { getApprovedVersion, scaleIngredientQty } from "@/lib/recipe-utils";
import {
  initialCustomerOrders,
  initialOrderPlans,
  initialOrderWorkflowLogs,
  initialUrgentRequests,
  initialWorkflowNotifications,
} from "@/lib/order-planning-mock-data";
import type { UserRole } from "@/types";
import type {
  CustomerOrder,
  CustomerOrderItem,
  OrderPlan,
  OrderPlanStatus,
  OrderPriority,
  OrderWorkflowLog,
  PlanIngredientRequirement,
  UrgentStockRequest,
  WorkflowNotification,
} from "@/types/order-planning";
import type { StockItem, StockOutlet } from "@/types/stock";

export interface OrderActionResult {
  ok: boolean;
  error?: string;
  id?: string;
  code?: string;
}

interface CreateOrderInput {
  customerOrTable: string;
  outlet: CustomerOrder["outlet"];
  orderType?: "Table" | "Event";
  eventName?: string;
  eventDate?: string;
  guestCount?: number;
  priority: OrderPriority;
  requiredBy: string;
  items: Omit<CustomerOrderItem, "id">[];
  notes?: string;
}

interface OrderPlanningState {
  orders: CustomerOrder[];
  plans: OrderPlan[];
  urgentRequests: UrgentStockRequest[];
  notifications: WorkflowNotification[];
  logs: OrderWorkflowLog[];

  createCustomerOrder: (
    input: CreateOrderInput,
    role: UserRole
  ) => OrderActionResult;

  confirmOrder: (orderId: string, role: UserRole) => OrderActionResult;

  linkOrderToProductionPlan: (
    orderId: string,
    productionPlanId: string,
    productionPlanNumber: string,
    role: UserRole
  ) => OrderActionResult;

  requestOrderModification: (
    orderId: string,
    reason: string,
    role: UserRole
  ) => OrderActionResult;

  rejectCustomerOrder: (
    orderId: string,
    reason: string,
    role: UserRole
  ) => OrderActionResult;

  markOrderProductionCompleted: (
    orderIds: string[],
    reference: string,
    role: UserRole
  ) => void;

  createOrderPlan: (
    orderIds: string[],
    priority: OrderPriority,
    adminNotes: string,
    role: UserRole
  ) => OrderActionResult;

  getReservedQtyForItem: (itemId: string, excludePlanId?: string) => number;

  verifyAndAllocatePlan: (
    planId: string,
    storeNotes: string,
    forwardDespiteShortage: boolean,
    role: UserRole
  ) => OrderActionResult;

  initiatePlanReplenishment: (
    planId: string,
    role: UserRole
  ) => OrderActionResult;

  updateChefPlanStatus: (
    planId: string,
    nextStatus: OrderPlanStatus,
    chefNotes: string,
    role: UserRole
  ) => OrderActionResult;

  raiseUrgentStockRequest: (
    input: {
      planId: string;
      itemId: string;
      requiredQty: number;
      availableQty: number;
      urgencyLevel: "High" | "Critical";
      reason: string;
    },
    role: UserRole
  ) => OrderActionResult;

  resolveUrgentRequest: (
    urgentId: string,
    action: "transfer" | "issue" | "purchase" | "fulfill_purchase",
    options: { sourceOutlet?: StockOutlet; notes?: string },
    role: UserRole
  ) => OrderActionResult;

  markNotificationsRead: (role: UserRole) => void;
  resetOrderWorkflowDemo: () => void;
}

/**
 * Module 3 only seeds stock rows for part of the catalogue. Ingredients cooked by
 * Module 4 may not have a row yet, so create one on first movement using the
 * catalogue balance as the opening baseline (or 0 for purchases).
 */
function ensureStockItem(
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

function nextSeq(prefix: string, existing: string[]): string {
  let max = 0;
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`^${escaped}(\\d+)$`);
  for (const c of existing) {
    const m = c.match(re);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > max) max = n;
    }
  }
  return `${prefix}${String(max + 1).padStart(4, "0")}`;
}

export const useOrderPlanningStore = create<OrderPlanningState>()(
  persist(
    (set, get) => ({
      orders: initialCustomerOrders,
      plans: initialOrderPlans,
      urgentRequests: initialUrgentRequests,
      notifications: initialWorkflowNotifications,
      logs: initialOrderWorkflowLogs,

      createCustomerOrder: (input, role) => {
        if (!input.customerOrTable.trim()) {
          return { ok: false, error: "Customer name or table/event is required." };
        }
        if (!input.items.length) {
          return { ok: false, error: "Add at least one item to the order." };
        }
        const now = new Date().toISOString();
        const orderNumber = nextSeq(
          "ORD-",
          get().orders.map((o) => o.orderNumber)
        );
        const id = `ord-${Date.now()}`;
        const actor = ROLE_LABELS[role];

        const order: CustomerOrder = {
          id,
          orderNumber,
          customerOrTable: input.customerOrTable.trim(),
          outlet: input.outlet,
          orderType: input.orderType,
          eventName: input.eventName?.trim() || undefined,
          eventDate: input.eventDate,
          guestCount: input.guestCount,
          priority: input.priority,
          requiredBy: input.requiredBy,
          items: input.items.map((it, idx) => ({
            ...it,
            id: `oi-${Date.now()}-${idx}`,
          })),
          notes: input.notes?.trim() || undefined,
          status: "Submitted",
          createdBy: actor,
          createdByRole: role,
          createdAt: now,
        };

        set((s) => ({
          orders: [order, ...s.orders],
          notifications: [
            {
              id: `wn-${Date.now()}`,
              targetRoles: ["admin"],
              title: `New Order ${orderNumber}`,
              message: `${actor} submitted ${orderNumber} (${order.customerOrTable}, ${order.items.length} items).`,
              link: "/orders/planning",
              read: false,
              createdAt: now,
            },
            ...s.notifications,
          ],
          logs: [
            {
              id: `owl-${Date.now()}`,
              entityNumber: orderNumber,
              action: "Order Submitted",
              actor,
              details: `${orderNumber} created for ${order.customerOrTable} (${order.priority} priority).`,
              createdAt: now,
            },
            ...s.logs,
          ],
        }));

        return { ok: true, id, code: orderNumber };
      },

      confirmOrder: (orderId, role) => {
        const order = get().orders.find((o) => o.id === orderId);
        if (!order) return { ok: false, error: "Order not found." };
        const now = new Date().toISOString();
        set((s) => ({
          orders: s.orders.map((o) =>
            o.id === orderId ? { ...o, status: "Confirmed" } : o
          ),
          logs: [
            {
              id: `owl-${Date.now()}`,
              entityNumber: order.orderNumber,
              action: "Order Confirmed",
              actor: ROLE_LABELS[role],
              details: `${order.orderNumber} confirmed by Admin for planning.`,
              createdAt: now,
            },
            ...s.logs,
          ],
        }));
        return { ok: true };
      },

      linkOrderToProductionPlan: (
        orderId,
        productionPlanId,
        productionPlanNumber,
        role
      ) => {
        const order = get().orders.find((o) => o.id === orderId);
        if (!order) return { ok: false, error: "Order not found." };
        const now = new Date().toISOString();
        const actor = ROLE_LABELS[role];
        set((s) => ({
          orders: s.orders.map((o) =>
            o.id === orderId
              ? { ...o, status: "Planned", productionPlanId }
              : o
          ),
          logs: [
            {
              id: `owl-${Date.now()}`,
              entityNumber: order.orderNumber,
              action: "Order-linked Production Plan Created",
              actor,
              details: `${order.orderNumber} linked to production plan ${productionPlanNumber}.`,
              createdAt: now,
            },
            ...s.logs,
          ],
        }));
        return { ok: true };
      },

      requestOrderModification: (orderId, reason, role) => {
        const order = get().orders.find((o) => o.id === orderId);
        if (!order) return { ok: false, error: "Order not found." };
        if (!reason.trim()) {
          return { ok: false, error: "Describe the modification required." };
        }
        const now = new Date().toISOString();
        const actor = ROLE_LABELS[role];
        set((s) => ({
          orders: s.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  status: "Submitted",
                  notes: `${o.notes ? `${o.notes} · ` : ""}Admin requested changes: ${reason.trim()}`,
                }
              : o
          ),
          notifications: [
            {
              id: `wn-${Date.now()}`,
              targetRoles: ["manager", "cashier"],
              title: `Changes requested · ${order.orderNumber}`,
              message: reason.trim(),
              link: "/orders/create",
              read: false,
              createdAt: now,
            },
            ...s.notifications,
          ],
          logs: [
            {
              id: `owl-${Date.now()}`,
              entityNumber: order.orderNumber,
              action: "Modification Requested",
              actor,
              details: reason.trim(),
              createdAt: now,
            },
            ...s.logs,
          ],
        }));
        return { ok: true };
      },

      rejectCustomerOrder: (orderId, reason, role) => {
        const order = get().orders.find((o) => o.id === orderId);
        if (!order) return { ok: false, error: "Order not found." };
        if (!reason.trim()) return { ok: false, error: "Rejection reason is required." };
        const now = new Date().toISOString();
        const actor = ROLE_LABELS[role];
        set((s) => ({
          orders: s.orders.map((o) =>
            o.id === orderId ? { ...o, status: "Cancelled", notes: reason.trim() } : o
          ),
          notifications: [
            {
              id: `wn-${Date.now()}`,
              targetRoles: ["manager", "cashier"],
              title: `Order rejected · ${order.orderNumber}`,
              message: reason.trim(),
              link: "/orders/create",
              read: false,
              createdAt: now,
            },
            ...s.notifications,
          ],
          logs: [
            {
              id: `owl-${Date.now()}`,
              entityNumber: order.orderNumber,
              action: "Order Rejected",
              actor,
              details: reason.trim(),
              createdAt: now,
            },
            ...s.logs,
          ],
        }));
        return { ok: true };
      },

      markOrderProductionCompleted: (orderIds, reference, role) => {
        if (orderIds.length === 0) return;
        const now = new Date().toISOString();
        const actor = ROLE_LABELS[role];
        const idSet = new Set(orderIds);
        set((s) => ({
          orders: s.orders.map((o) =>
            idSet.has(o.id) ? { ...o, status: "Completed" } : o
          ),
          logs: [
            {
              id: `owl-${Date.now()}`,
              entityNumber: reference,
              action: "Order Fulfilled from Production",
              actor,
              details: `Finished goods distributed for ${s.orders
                .filter((o) => idSet.has(o.id))
                .map((o) => o.orderNumber)
                .join(", ")}.`,
              createdAt: now,
            },
            ...s.logs,
          ],
        }));
      },

      createOrderPlan: (orderIds, priority, adminNotes, role) => {
        if (orderIds.length === 0) {
          return { ok: false, error: "Select at least one order to consolidate into a plan." };
        }
        const selected = get().orders.filter(
          (o) =>
            orderIds.includes(o.id) &&
            (o.status === "Submitted" || o.status === "Confirmed")
        );
        if (selected.length === 0) {
          return { ok: false, error: "Selected orders are already planned or completed." };
        }

        const recipes = useRecipeStore.getState().recipes;
        const itemsById = useCatalogueStore.getState().itemsById;
        const reqMap = new Map<string, { qty: number; unit: string }>();

        for (const ord of selected) {
          for (const line of ord.items) {
            const recipe = recipes.find((r) => r.outputItemId === line.itemId);
            const approved = recipe ? getApprovedVersion(recipe) : undefined;
            if (approved) {
              const ratio = approved.outputQty > 0 ? line.qty / approved.outputQty : 1;
              for (const ing of approved.ingredients) {
                const q = scaleIngredientQty(ing, ratio);
                const cur = reqMap.get(ing.itemId) ?? { qty: 0, unit: ing.unit };
                cur.qty = round2(cur.qty + q);
                reqMap.set(ing.itemId, cur);
              }
            } else {
              const catItem = itemsById[line.itemId];
              const cur = reqMap.get(line.itemId) ?? {
                qty: 0,
                unit: catItem?.baseUnit ?? line.unit,
              };
              cur.qty = round2(cur.qty + line.qty);
              reqMap.set(line.itemId, cur);
            }
          }
        }

        const requirements: PlanIngredientRequirement[] = Array.from(
          reqMap.entries()
        ).map(([itemId, info], idx) => ({
          id: `req-${Date.now()}-${idx}`,
          itemId,
          requiredQty: info.qty,
          allocatedQty: 0,
          shortageQty: 0,
          unit: info.unit,
          verified: false,
        }));

        const now = new Date().toISOString();
        const planNumber = nextSeq(
          "PLN-",
          get().plans.map((p) => p.planNumber)
        );
        const planId = `pln-${Date.now()}`;
        const actor = ROLE_LABELS[role];

        const newPlan: OrderPlan = {
          id: planId,
          planNumber,
          orderIds: selected.map((o) => o.id),
          orderNumbers: selected.map((o) => o.orderNumber),
          priority,
          requiredBy: selected[0].requiredBy,
          assignedStoreManager: "Store Manager",
          status: "Pending Stock Verification",
          requirements,
          adminNotes: adminNotes.trim() || undefined,
          createdBy: actor,
          createdAt: now,
        };

        const idSet = new Set(selected.map((o) => o.id));
        set((s) => ({
          plans: [newPlan, ...s.plans],
          orders: s.orders.map((o) =>
            idSet.has(o.id) ? { ...o, status: "Planned", planId } : o
          ),
          notifications: [
            {
              id: `wn-${Date.now()}`,
              targetRoles: ["store_manager"],
              title: `New Order Plan ${planNumber}`,
              message: `Admin consolidated ${selected.map((o) => o.orderNumber).join(", ")} into ${planNumber} for stock verification.`,
              link: "/orders/stock-verify",
              read: false,
              createdAt: now,
            },
            ...s.notifications,
          ],
          logs: [
            {
              id: `owl-${Date.now()}`,
              entityNumber: planNumber,
              action: "Order Plan Created & Assigned",
              actor,
              details: `${planNumber} (${selected.length} orders, ${requirements.length} material lines) assigned to Store Manager.`,
              createdAt: now,
            },
            ...s.logs,
          ],
        }));

        return { ok: true, id: planId, code: planNumber };
      },

      getReservedQtyForItem: (itemId, excludePlanId) => {
        const activeReserveStatuses: OrderPlanStatus[] = [
          "Stock Verified",
          "Assigned to Chef",
          "Accepted",
          "Preparing",
        ];
        return round2(
          get()
            .plans.filter(
              (p) =>
                p.id !== excludePlanId &&
                activeReserveStatuses.includes(p.status)
            )
            .flatMap((p) => p.requirements)
            .filter((r) => r.itemId === itemId)
            .reduce((sum, r) => sum + r.allocatedQty, 0)
        );
      },

      verifyAndAllocatePlan: (planId, storeNotes, forwardDespiteShortage, role) => {
        const plan = get().plans.find((p) => p.id === planId);
        if (!plan) return { ok: false, error: "Order plan not found." };

        const stockItems = useStockStore.getState().stockItems;
        const catItems = useCatalogueStore.getState().itemsById;

        let anyShortage = false;
        const updatedReqs: PlanIngredientRequirement[] = plan.requirements.map(
          (req) => {
            const si = stockItems.find((x) => x.itemId === req.itemId);
            const storeAvail = si ? si.storeStock : catItems[req.itemId]?.stock ?? 0;
            const alreadyReserved = get().getReservedQtyForItem(req.itemId, plan.id);
            const freeAvail = Math.max(0, round2(storeAvail - alreadyReserved));
            const allocatedQty = Math.min(req.requiredQty, freeAvail);
            const shortageQty = Math.max(0, round2(req.requiredQty - allocatedQty));
            if (shortageQty > 0) anyShortage = true;
            return {
              ...req,
              allocatedQty,
              shortageQty,
              verified: true,
            };
          }
        );

        const nextStatus: OrderPlanStatus =
          anyShortage && !forwardDespiteShortage
            ? "Shortage Flagged"
            : "Assigned to Chef";
        const now = new Date().toISOString();
        const actor = ROLE_LABELS[role];
        const orderIdSet = new Set(plan.orderIds);

        set((s) => ({
          plans: s.plans.map((p) =>
            p.id === planId
              ? {
                  ...p,
                  status: nextStatus,
                  requirements: updatedReqs,
                  storeNotes: storeNotes.trim() || undefined,
                  verifiedAt: now,
                  assignedChef: nextStatus === "Assigned to Chef" ? "Chef" : p.assignedChef,
                }
              : p
          ),
          orders: s.orders.map((o) =>
            orderIdSet.has(o.id)
              ? {
                  ...o,
                  status:
                    nextStatus === "Assigned to Chef"
                      ? "Stock Verified"
                      : "On Hold – Stock Shortage",
                }
              : o
          ),
          notifications: [
            {
              id: `wn-${Date.now()}`,
              targetRoles:
                nextStatus === "Assigned to Chef"
                  ? ["chef", "manager", "cashier"]
                  : ["admin", "store_manager"],
              title:
                nextStatus === "Assigned to Chef"
                  ? `Verified Plan ${plan.planNumber} Ready`
                  : `Stock Shortage in ${plan.planNumber}`,
              message:
                nextStatus === "Assigned to Chef"
                  ? `${plan.planNumber} verified & allocated by Store Manager. Ready for kitchen.`
                  : `${plan.planNumber} has ingredient shortages requiring replenishment.`,
              link:
                nextStatus === "Assigned to Chef"
                  ? "/orders/kitchen"
                  : "/orders/stock-verify",
              read: false,
              createdAt: now,
            },
            ...s.notifications,
          ],
          logs: [
            {
              id: `owl-${Date.now()}`,
              entityNumber: plan.planNumber,
              action:
                nextStatus === "Assigned to Chef"
                  ? "Stock Verified & Forwarded to Chef"
                  : "Stock Shortage Flagged",
              actor,
              details:
                nextStatus === "Assigned to Chef"
                  ? `Allocated stock for ${plan.planNumber} and forwarded to Chef.`
                  : `Shortages detected during verification of ${plan.planNumber}.`,
              createdAt: now,
            },
            ...s.logs,
          ],
        }));

        return { ok: true, code: plan.planNumber };
      },

      initiatePlanReplenishment: (planId, role) => {
        const plan = get().plans.find((p) => p.id === planId);
        if (!plan) return { ok: false, error: "Plan not found." };
        const shortages = plan.requirements.filter((r) => r.shortageQty > 0);
        if (shortages.length === 0) {
          return { ok: false, error: "No shortages found on this plan." };
        }
        const itemsById = useCatalogueStore.getState().itemsById;
        const res = useProcurementStore.getState().createMultiItemRequest(
          {
            department: "Main Store",
            priority: "Urgent",
            notes: `Replenishment for Order Plan ${plan.planNumber}`,
            items: shortages.map((s) => {
              const item = itemsById[s.itemId];
              const pack = item?.packs[0];
              const factor = pack && pack.factor > 0 ? pack.factor : 1;
              return {
                itemId: s.itemId,
                packId: pack?.id ?? "pack-1",
                requestedQty: Math.max(1, Math.ceil(s.shortageQty / factor)),
                remarks: `Plan ${plan.planNumber} shortage: ${s.shortageQty} ${s.unit}`,
              };
            }),
          },
          role
        );
        if (!res.ok) return { ok: false, error: res.error };

        const now = new Date().toISOString();
        set((s) => ({
          notifications: [
            {
              id: `wn-${Date.now()}`,
              targetRoles: ["purchase_manager", "admin"],
              title: `Replenishment PR ${res.code}`,
              message: `Store Manager raised ${res.code} for shortages in ${plan.planNumber}.`,
              link: "/procurement/requests",
              read: false,
              createdAt: now,
            },
            ...s.notifications,
          ],
          logs: [
            {
              id: `owl-${Date.now()}`,
              entityNumber: plan.planNumber,
              action: "Replenishment Initiated",
              actor: ROLE_LABELS[role],
              details: `Raised Purchase Request ${res.code} for ${shortages.length} shortage item(s).`,
              createdAt: now,
            },
            ...s.logs,
          ],
        }));

        return { ok: true, code: res.code };
      },

      updateChefPlanStatus: (planId, nextStatus, chefNotes, role) => {
        const plan = get().plans.find((p) => p.id === planId);
        if (!plan) return { ok: false, error: "Order plan not found." };

        const hasOpenUrgent = get().urgentRequests.some(
          (u) =>
            u.planId === planId &&
            u.status !== "Fulfilled" &&
            u.status !== "Issued from Store" &&
            u.status !== "Transferred from Other Store"
        );
        const hasShortage = plan.requirements.some((r) => r.shortageQty > 0);

        if (
          (nextStatus === "Preparing" || nextStatus === "Completed") &&
          (hasOpenUrgent || hasShortage)
        ) {
          return {
            ok: false,
            error:
              "Cannot proceed with cooking: essential ingredients have unresolved shortages. Raise an Urgent Stock Request or wait for Store Manager replenishment.",
          };
        }

        const now = new Date().toISOString();
        const actor = ROLE_LABELS[role];
        const orderIdSet = new Set(plan.orderIds);

        // On Completed, deduct allocated quantities from Module 3 Main Store stock
        if (nextStatus === "Completed") {
          const stockState = useStockStore.getState();
          const todayStr = now.slice(0, 10);
          const timeStr = new Date().toTimeString().slice(0, 5);
          for (const req of plan.requirements) {
            const si = ensureStockItem(req.itemId, todayStr);
            // Urgent issues already left the store, so only consume the remainder here.
            const consumedQty = Math.max(
              0,
              round2(req.allocatedQty - (req.issuedQty ?? 0))
            );
            if (si && consumedQty > 0) {
              const nextStore = Math.max(0, round2(si.storeStock - consumedQty));
              const totalAfter =
                nextStore +
                (si.outletStock["Outlet A"] ?? 0) +
                (si.outletStock["Outlet B"] ?? 0);
              stockState.updateStockItem(req.itemId, {
                storeStock: nextStore,
                lastIssueDate: todayStr,
                lastMovementDate: todayStr,
              });
              useStockStore.setState((prev) => ({
                ledger: [
                  ...prev.ledger,
                  {
                    id: `led-ord-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                    itemId: req.itemId,
                    date: todayStr,
                    time: timeStr,
                    docNumber: plan.planNumber,
                    type: "Stock Out",
                    description: `Consumed for kitchen order plan ${plan.planNumber}`,
                    qtyIn: 0,
                    qtyOut: consumedQty,
                    unitPrice: si.avgCost,
                    runningBalance: totalAfter,
                    location: "Main Store",
                    reference: plan.orderNumbers.join(", "),
                    source: "Order Kitchen Consumption",
                    user: actor,
                  },
                ],
              }));
            }
          }
        }

        set((s) => ({
          plans: s.plans.map((p) =>
            p.id === planId
              ? {
                  ...p,
                  status: nextStatus,
                  chefNotes: chefNotes.trim() || p.chefNotes,
                  completedAt: nextStatus === "Completed" ? now : p.completedAt,
                }
              : p
          ),
          orders: s.orders.map((o) =>
            orderIdSet.has(o.id)
              ? {
                  ...o,
                  status:
                    nextStatus === "Completed"
                      ? "Completed"
                      : nextStatus === "On Hold – Stock Shortage"
                      ? "On Hold – Stock Shortage"
                      : "In Kitchen",
                }
              : o
          ),
          notifications: [
            {
              id: `wn-${Date.now()}`,
              targetRoles:
                nextStatus === "Completed"
                  ? ["manager", "cashier", "admin"]
                  : ["admin", "manager", "cashier"],
              title: `${plan.planNumber} · ${nextStatus}`,
              message: `Chef updated ${plan.planNumber} (${plan.orderNumbers.join(", ")}) to ${nextStatus}.`,
              link: "/orders/create",
              read: false,
              createdAt: now,
            },
            ...s.notifications,
          ],
          logs: [
            {
              id: `owl-${Date.now()}`,
              entityNumber: plan.planNumber,
              action: `Kitchen Status: ${nextStatus}`,
              actor,
              details: `Updated ${plan.planNumber} to ${nextStatus}.`,
              createdAt: now,
            },
            ...s.logs,
          ],
        }));

        return { ok: true, code: plan.planNumber };
      },

      raiseUrgentStockRequest: (input, role) => {
        const plan = get().plans.find((p) => p.id === input.planId);
        if (!plan) return { ok: false, error: "Order plan not found." };
        const shortageQty = Math.max(0, round2(input.requiredQty - input.availableQty));
        if (shortageQty <= 0) {
          return { ok: false, error: "Shortage quantity must be greater than zero." };
        }
        if (!input.reason.trim()) {
          return { ok: false, error: "Reason for urgent stock request is required." };
        }

        const item = useCatalogueStore.getState().itemsById[input.itemId];
        const duplicate = get().urgentRequests.some(
          (u) =>
            u.planId === plan.id &&
            u.itemId === input.itemId &&
            (u.status === "Pending Store Manager" || u.status === "Purchase Requested")
        );
        if (duplicate) {
          return {
            ok: false,
            error: "An urgent request for this ingredient is already open with the Store Manager.",
          };
        }
        const planLine = plan.requirements.find((r) => r.itemId === input.itemId);
        if (planLine && planLine.shortageQty <= 0) {
          return {
            ok: false,
            error: `${item?.name ?? input.itemId} is already fully allocated on ${plan.planNumber}. Raise an urgent request only for a shortage line.`,
          };
        }
        const now = new Date().toISOString();
        const requestNumber = nextSeq(
          "USR-",
          get().urgentRequests.map((u) => u.requestNumber)
        );
        const id = `usr-${Date.now()}`;
        const actor = ROLE_LABELS[role];

        const urgent: UrgentStockRequest = {
          id,
          requestNumber,
          planId: plan.id,
          planNumber: plan.planNumber,
          itemId: input.itemId,
          requiredQty: input.requiredQty,
          availableQty: input.availableQty,
          shortageQty,
          unit: item?.baseUnit ?? "kg",
          urgencyLevel: input.urgencyLevel,
          reason: input.reason.trim(),
          status: "Pending Store Manager",
          requestedBy: actor,
          requestedAt: now,
        };

        const orderIdSet = new Set(plan.orderIds);

        set((s) => ({
          urgentRequests: [urgent, ...s.urgentRequests],
          plans: s.plans.map((p) =>
            p.id === plan.id
              ? {
                  ...p,
                  status: "On Hold – Stock Shortage",
                  requirements: p.requirements.some((r) => r.itemId === input.itemId)
                    ? p.requirements.map((r) =>
                        r.itemId === input.itemId
                          ? { ...r, shortageQty: Math.max(r.shortageQty, shortageQty) }
                          : r
                      )
                    : [
                        ...p.requirements,
                        {
                          id: `req-${Date.now()}`,
                          itemId: input.itemId,
                          requiredQty: input.requiredQty,
                          allocatedQty: input.availableQty,
                          shortageQty,
                          unit: item?.baseUnit ?? "kg",
                          verified: false,
                        },
                      ],
                }
              : p
          ),
          orders: s.orders.map((o) =>
            orderIdSet.has(o.id) ? { ...o, status: "On Hold – Stock Shortage" } : o
          ),
          notifications: [
            {
              id: `wn-${Date.now()}`,
              targetRoles: ["store_manager", "admin"],
              title: `Urgent Stock Request ${requestNumber}`,
              message: `Chef needs ${shortageQty} ${urgent.unit} of ${item?.name ?? input.itemId} for ${plan.planNumber} (${input.urgencyLevel}).`,
              link: "/orders/urgent-requests",
              read: false,
              createdAt: now,
            },
            ...s.notifications,
          ],
          logs: [
            {
              id: `owl-${Date.now()}`,
              entityNumber: requestNumber,
              action: "Urgent Stock Request Raised",
              actor,
              details: `${requestNumber} (${input.urgencyLevel}) for ${item?.name}: short ${shortageQty} ${urgent.unit}.`,
              createdAt: now,
            },
            ...s.logs,
          ],
        }));

        return { ok: true, id, code: requestNumber };
      },

      resolveUrgentRequest: (urgentId, action, options, role) => {
        const urgent = get().urgentRequests.find((u) => u.id === urgentId);
        if (!urgent) return { ok: false, error: "Urgent request not found." };

        const stockState = useStockStore.getState();
        const si = stockState.getStockItem(urgent.itemId);
        const item = useCatalogueStore.getState().itemsById[urgent.itemId];
        const now = new Date().toISOString();
        const todayStr = now.slice(0, 10);
        const timeStr = new Date().toTimeString().slice(0, 5);
        const actor = ROLE_LABELS[role];

        if (action === "transfer") {
          const sourceOutlet = options.sourceOutlet ?? "Outlet A";
          if (sourceOutlet === "Main Store") {
            return { ok: false, error: "Select another store (Outlet A or Outlet B) for transfer." };
          }
          const outletAvail = si?.outletStock[sourceOutlet] ?? 0;
          if (outletAvail < urgent.shortageQty) {
            return {
              ok: false,
              error: `Insufficient stock in ${sourceOutlet} (${outletAvail} ${urgent.unit} available, need ${urgent.shortageQty}).`,
            };
          }
          if (si) {
            const nextOutlet = round2(outletAvail - urgent.shortageQty);
            const nextStore = round2(si.storeStock + urgent.shortageQty);
            const totalAfter =
              nextStore +
              (sourceOutlet === "Outlet A" ? nextOutlet : si.outletStock["Outlet A"] ?? 0) +
              (sourceOutlet === "Outlet B" ? nextOutlet : si.outletStock["Outlet B"] ?? 0);

            stockState.updateStockItem(urgent.itemId, {
              storeStock: nextStore,
              outletStock: { ...si.outletStock, [sourceOutlet]: nextOutlet },
              lastMovementDate: todayStr,
            });
            useStockStore.setState((prev) => ({
              ledger: [
                ...prev.ledger,
                {
                  id: `led-trf-out-${Date.now()}`,
                  itemId: urgent.itemId,
                  date: todayStr,
                  time: timeStr,
                  docNumber: urgent.requestNumber,
                  type: "Transfer Out",
                  description: `Urgent transfer from ${sourceOutlet} for ${urgent.planNumber}`,
                  qtyIn: 0,
                  qtyOut: urgent.shortageQty,
                  unitPrice: si.avgCost,
                  runningBalance: totalAfter,
                  location: sourceOutlet,
                  reference: urgent.requestNumber,
                  source: "Urgent Transfer",
                  user: actor,
                },
                {
                  id: `led-trf-${Date.now()}`,
                  itemId: urgent.itemId,
                  date: todayStr,
                  time: timeStr,
                  docNumber: urgent.requestNumber,
                  type: "Transfer In",
                  description: `Urgent transfer from ${sourceOutlet} to Main Store for ${urgent.planNumber}`,
                  qtyIn: urgent.shortageQty,
                  qtyOut: 0,
                  unitPrice: si.avgCost,
                  runningBalance: totalAfter,
                  location: "Main Store",
                  reference: urgent.requestNumber,
                  source: `Transfer from ${sourceOutlet}`,
                  user: actor,
                },
              ],
            }));
          }

          set((s) => ({
            urgentRequests: s.urgentRequests.map((u) =>
              u.id === urgentId
                ? {
                    ...u,
                    status: "Transferred from Other Store",
                    resolutionNotes: options.notes || `Transferred ${urgent.shortageQty} ${urgent.unit} from ${sourceOutlet}`,
                    resolvedBy: actor,
                    resolvedAt: now,
                  }
                : u
            ),
            plans: s.plans.map((p) =>
              p.id === urgent.planId
                ? {
                    ...p,
                    status: "Assigned to Chef",
                    requirements: p.requirements.map((r) =>
                      r.itemId === urgent.itemId
                        ? {
                            ...r,
                            allocatedQty: round2(r.allocatedQty + urgent.shortageQty),
                            shortageQty: 0,
                            verified: true,
                          }
                        : r
                    ),
                  }
                : p
            ),
            notifications: [
              {
                id: `wn-${Date.now()}`,
                targetRoles: ["chef", "admin"],
                title: `Stock Transferred · ${urgent.requestNumber}`,
                message: `${urgent.shortageQty} ${urgent.unit} of ${item?.name} transferred from ${sourceOutlet}. Resume cooking ${urgent.planNumber}.`,
                link: "/orders/kitchen",
                read: false,
                createdAt: now,
              },
              ...s.notifications,
            ],
            logs: [
              {
                id: `owl-${Date.now()}`,
                entityNumber: urgent.requestNumber,
                action: "Transferred from Other Store",
                actor,
                details: `Transferred ${urgent.shortageQty} ${urgent.unit} from ${sourceOutlet} for ${urgent.planNumber}.`,
                createdAt: now,
              },
              ...s.logs,
            ],
          }));
          return { ok: true };
        }

        if (action === "issue") {
          const issueStock = ensureStockItem(urgent.itemId, todayStr);
          const storeAvail = issueStock.storeStock;
          if (storeAvail < urgent.shortageQty) {
            return {
              ok: false,
              error: `Main Store only has ${storeAvail} ${urgent.unit}. Use Transfer or Urgent Purchase.`,
            };
          }

          // Stock physically leaves the store now — post it immediately so balances stay accurate.
          const nextStore = round2(storeAvail - urgent.shortageQty);
          const totalAfter =
            nextStore +
            (issueStock.outletStock["Outlet A"] ?? 0) +
            (issueStock.outletStock["Outlet B"] ?? 0);
          stockState.updateStockItem(urgent.itemId, {
            storeStock: nextStore,
            lastIssueDate: todayStr,
            lastMovementDate: todayStr,
          });
          useStockStore.setState((prev) => ({
            ledger: [
              ...prev.ledger,
              {
                id: `led-urgent-${Date.now()}`,
                itemId: urgent.itemId,
                date: todayStr,
                time: timeStr,
                docNumber: urgent.requestNumber,
                type: "Stock Out",
                description: `Urgent issue to Kitchen for ${urgent.planNumber}`,
                qtyIn: 0,
                qtyOut: urgent.shortageQty,
                unitPrice: issueStock.avgCost,
                runningBalance: totalAfter,
                location: "Main Store",
                reference: urgent.requestNumber,
                source: "Urgent Stock Issue",
                user: actor,
              },
            ],
          }));

          set((s) => ({
            urgentRequests: s.urgentRequests.map((u) =>
              u.id === urgentId
                ? {
                    ...u,
                    status: "Issued from Store",
                    resolutionNotes: options.notes || "Issued from Main Store reserve",
                    resolvedBy: actor,
                    resolvedAt: now,
                  }
                : u
            ),
            plans: s.plans.map((p) =>
              p.id === urgent.planId
                ? {
                    ...p,
                    status: "Assigned to Chef",
                    requirements: p.requirements.map((r) =>
                      r.itemId === urgent.itemId
                        ? {
                            ...r,
                            allocatedQty: round2(r.allocatedQty + urgent.shortageQty),
                            issuedQty: round2((r.issuedQty ?? 0) + urgent.shortageQty),
                            shortageQty: 0,
                            verified: true,
                          }
                        : r
                    ),
                  }
                : p
            ),
            notifications: [
              {
                id: `wn-${Date.now()}`,
                targetRoles: ["chef", "admin"],
                title: `Stock Issued · ${urgent.requestNumber}`,
                message: `${urgent.shortageQty} ${urgent.unit} of ${item?.name} issued from Main Store. Resume ${urgent.planNumber}.`,
                link: "/orders/kitchen",
                read: false,
                createdAt: now,
              },
              ...s.notifications,
            ],
            logs: [
              {
                id: `owl-${Date.now()}`,
                entityNumber: urgent.requestNumber,
                action: "Issued from Main Store",
                actor,
                details: `Issued ${urgent.shortageQty} ${urgent.unit} of ${item?.name} to Chef.`,
                createdAt: now,
              },
              ...s.logs,
            ],
          }));
          return { ok: true };
        }

        if (action === "purchase") {
          const pack = item?.packs[0];
          const factor = pack && pack.factor > 0 ? pack.factor : 1;
          const prRes = useProcurementStore.getState().createMultiItemRequest(
            {
              department: "Main Store",
              priority: "Urgent",
              notes: `Urgent procurement for ${urgent.requestNumber} (${urgent.planNumber}): ${urgent.reason}`,
              items: [
                {
                  itemId: urgent.itemId,
                  packId: pack?.id ?? "pack-1",
                  requestedQty: Math.max(1, Math.ceil(urgent.shortageQty / factor)),
                  remarks: `Urgent shortfall: ${urgent.shortageQty} ${urgent.unit}`,
                },
              ],
            },
            role
          );
          if (!prRes.ok) return { ok: false, error: prRes.error };

          set((s) => ({
            urgentRequests: s.urgentRequests.map((u) =>
              u.id === urgentId
                ? {
                    ...u,
                    status: "Purchase Requested",
                    linkedPrCode: prRes.code,
                    resolutionNotes: options.notes || `Forwarded to Purchase Manager as ${prRes.code}`,
                    resolvedBy: actor,
                    resolvedAt: now,
                  }
                : u
            ),
            notifications: [
              {
                id: `wn-${Date.now()}`,
                targetRoles: ["purchase_manager", "admin"],
                title: `Urgent Purchase ${prRes.code}`,
                message: `Store Manager raised ${prRes.code} for ${urgent.requestNumber} (${item?.name}).`,
                link: "/procurement/requests",
                read: false,
                createdAt: now,
              },
              ...s.notifications,
            ],
            logs: [
              {
                id: `owl-${Date.now()}`,
                entityNumber: urgent.requestNumber,
                action: "Urgent Purchase Requested",
                actor,
                details: `Created ${prRes.code} and forwarded to Purchase Manager/Admin.`,
                createdAt: now,
              },
              ...s.logs,
            ],
          }));
          return { ok: true, code: prRes.code };
        }

        // action === "fulfill_purchase" (when urgent purchase arrives & is issued to Chef)
        // Start a fresh stock row at 0 — the purchase receipt is the opening balance.
        const receiveItem = ensureStockItem(urgent.itemId, todayStr, 0);
        stockState.applyStockIn({
          itemId: urgent.itemId,
          packId: item?.packs[0]?.id ?? "pack-1",
          qtyPacks: urgent.shortageQty,
          unitPricePerPack: receiveItem.avgCost,
          factor: 1,
          date: todayStr,
          docNumber: urgent.linkedPrCode ?? urgent.requestNumber,
          reference: urgent.requestNumber,
          source: "Urgent Replenishment Receipt",
          remarks: `Received and allocated to ${urgent.planNumber}`,
        });

        {
          // Hand the received stock straight to the kitchen so the balance reflects the issue.
          const received = useStockStore.getState().getStockItem(urgent.itemId);
          if (received) {
            const nextStore = Math.max(
              0,
              round2(received.storeStock - urgent.shortageQty)
            );
            const totalAfter =
              nextStore +
              (received.outletStock["Outlet A"] ?? 0) +
              (received.outletStock["Outlet B"] ?? 0);
            stockState.updateStockItem(urgent.itemId, {
              storeStock: nextStore,
              lastIssueDate: todayStr,
              lastMovementDate: todayStr,
            });
            useStockStore.setState((prev) => ({
              ledger: [
                ...prev.ledger,
                {
                  id: `led-urgent-receive-${Date.now()}`,
                  itemId: urgent.itemId,
                  date: todayStr,
                  time: timeStr,
                  docNumber: urgent.requestNumber,
                  type: "Stock Out",
                  description: `Urgent replenishment issued to Kitchen for ${urgent.planNumber}`,
                  qtyIn: 0,
                  qtyOut: urgent.shortageQty,
                  unitPrice: received.avgCost,
                  runningBalance: totalAfter,
                  location: "Main Store",
                  reference: urgent.linkedPrCode ?? urgent.requestNumber,
                  source: "Urgent Replenishment Issue",
                  user: actor,
                },
              ],
            }));
          }
        }
        set((s) => ({
          urgentRequests: s.urgentRequests.map((u) =>
            u.id === urgentId
              ? {
                  ...u,
                  status: "Fulfilled",
                  resolutionNotes: "Urgent purchase received & issued to Chef",
                  resolvedBy: actor,
                  resolvedAt: now,
                }
              : u
          ),
          plans: s.plans.map((p) =>
            p.id === urgent.planId
              ? {
                  ...p,
                  status: "Assigned to Chef",
                  requirements: p.requirements.map((r) =>
                    r.itemId === urgent.itemId
                                              ? {
                            ...r,
                            allocatedQty: round2(r.allocatedQty + urgent.shortageQty),
                            issuedQty: round2((r.issuedQty ?? 0) + urgent.shortageQty),
                            shortageQty: 0,
                            verified: true,
                          }
                      : r
                  ),
                }
              : p
          ),
          notifications: [
            {
              id: `wn-${Date.now()}`,
              targetRoles: ["chef", "admin"],
              title: `Replenishment Arrived · ${urgent.requestNumber}`,
              message: `${item?.name} received & issued. You can now resume cooking ${urgent.planNumber}.`,
              link: "/orders/kitchen",
              read: false,
              createdAt: now,
            },
            ...s.notifications,
          ],
          logs: [
            {
              id: `owl-${Date.now()}`,
              entityNumber: urgent.requestNumber,
              action: "Replenishment Received & Issued",
              actor,
              details: `Fulfilled ${urgent.requestNumber}; ${urgent.planNumber} ready for Chef to resume.`,
              createdAt: now,
            },
            ...s.logs,
          ],
        }));
        return { ok: true };
      },

      markNotificationsRead: (role) => {
        set((s) => ({
          notifications: s.notifications.map((n) =>
            n.targetRoles.includes(role) ? { ...n, read: true } : n
          ),
        }));
      },

      resetOrderWorkflowDemo: () => {
        set({
          orders: initialCustomerOrders,
          plans: initialOrderPlans,
          urgentRequests: initialUrgentRequests,
          notifications: initialWorkflowNotifications,
          logs: initialOrderWorkflowLogs,
        });
      },
    }),
    {
      name: "hotelpro-order-planning",
      storage: createJSONStorage(() => localStorage),
    }
  )
);
