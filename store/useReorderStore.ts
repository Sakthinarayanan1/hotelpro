"use client";

import { create } from "zustand";
import type { UserRole } from "@/types";
import type {
  ReplenishmentRequest,
  ReplenishmentRequestItem,
  ReplenishmentStatus,
  ReorderAuditEntry,
  ReorderNotification,
  ReorderPriority,
} from "@/types/reorder";
import { canPerform, ROLE_LABELS, type PermissionAction } from "@/lib/permissions";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { useProcurementStore } from "@/store/useProcurementStore";
import { preferredVendorFor } from "@/lib/reorder-utils";

export interface ReorderActionResult {
  ok: boolean;
  error?: string;
  id?: string;
  code?: string;
  ids?: string[];
}

const ACTIVE_STATUSES: ReplenishmentStatus[] = [
  "Pending Review",
  "Under Review",
  "Vendor Selection",
];

const FINAL_STATUSES: ReplenishmentStatus[] = [
  "Partially Ordered",
  "Fully Ordered",
  "Rejected",
];

interface RaiseRequestItemInput {
  itemId: string;
  /** Quantity in the product's base unit */
  requestedQty: number;
  remarks?: string;
}

interface RaiseRequestInput {
  items: RaiseRequestItemInput[];
  store?: string;
  priority?: ReorderPriority;
  notes?: string;
}

interface PlaceOrdersInput {
  expectedDeliveryDate: string;
  notes?: string;
}

interface ReorderState {
  requests: ReplenishmentRequest[];
  notifications: ReorderNotification[];
  /** Next request number — first new submission becomes REQ-1025 */
  counter: number;

  setReorderLevel: (
    itemId: string,
    level: number,
    actorRole: UserRole
  ) => ReorderActionResult;
  raiseRequest: (
    input: RaiseRequestInput,
    actorRole: UserRole
  ) => ReorderActionResult;
  markUnderReview: (requestId: string, actorRole: UserRole) => ReorderActionResult;
  updateItemQty: (
    requestId: string,
    requestItemId: string,
    newQty: number,
    reason: string,
    actorRole: UserRole
  ) => ReorderActionResult;
  addItem: (
    requestId: string,
    input: { itemId: string; requestedQty: number; remarks?: string; reason: string },
    actorRole: UserRole
  ) => ReorderActionResult;
  removeItem: (
    requestId: string,
    requestItemId: string,
    reason: string,
    actorRole: UserRole
  ) => ReorderActionResult;
  approveItem: (
    requestId: string,
    requestItemId: string,
    actorRole: UserRole
  ) => ReorderActionResult;
  rejectItem: (
    requestId: string,
    requestItemId: string,
    reason: string,
    actorRole: UserRole
  ) => ReorderActionResult;
  setItemVendor: (
    requestId: string,
    requestItemId: string,
    vendorId: string,
    actorRole: UserRole
  ) => ReorderActionResult;
  applyVendorToAll: (
    requestId: string,
    vendorId: string,
    actorRole: UserRole
  ) => ReorderActionResult;
  setRequestRemarks: (
    requestId: string,
    remarks: string,
    actorRole: UserRole
  ) => ReorderActionResult;
  rejectRequest: (
    requestId: string,
    reason: string,
    actorRole: UserRole
  ) => ReorderActionResult;
  placeOrders: (
    requestId: string,
    input: PlaceOrdersInput,
    actorRole: UserRole
  ) => ReorderActionResult;
  activeRequestFor: (itemId: string) => ReplenishmentRequest | undefined;
  markNotificationRead: (notificationId: string) => void;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function totalStockOf(itemId: string): number {
  const si = useStockStore.getState().stockItems.find((s) => s.itemId === itemId);
  if (!si) return 0;
  return (
    si.storeStock +
    (si.outletStock["Outlet A"] ?? 0) +
    (si.outletStock["Outlet B"] ?? 0)
  );
}

function denied(
  role: UserRole,
  action: PermissionAction
): ReorderActionResult | null {
  if (canPerform(role, action)) return null;
  return {
    ok: false,
    error: `${ROLE_LABELS[role]} is not permitted to perform this replenishment action.`,
  };
}

function auditEntry(
  action: string,
  detail: string,
  actor: string,
  at = new Date().toISOString()
): ReorderAuditEntry {
  return {
    id: `raud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action,
    detail,
    actor,
    createdAt: at,
  };
}

function packFactor(packId: string, itemId: string): number {
  const item = useCatalogueStore.getState().itemsById[itemId];
  const pack = item?.packs.find((p) => p.id === packId) ?? item?.packs[0];
  return pack && pack.factor > 0 ? pack.factor : 1;
}

function packsForBaseQty(qty: number, factor: number): number {
  return Math.max(1, Math.ceil(qty / (factor > 0 ? factor : 1)));
}

function vendorUnitPrice(
  vendorId: string,
  itemId: string,
  packId: string,
  factor: number
): number {
  const procurement = useProcurementStore.getState();
  const mapped = procurement.vendorPrices.find(
    (vp) => vp.vendorId === vendorId && vp.itemId === itemId && vp.packId === packId
  );
  if (mapped) return mapped.unitPrice;
  const item = useCatalogueStore.getState().itemsById[itemId];
  const base = item?.avgCost || item?.lastCost || 10;
  return Math.round(base * factor * 100) / 100;
}

function latestReviewAudit(
  action: string,
  detail: string,
  actorRole: UserRole
): ReorderAuditEntry {
  return auditEntry(action, detail, ROLE_LABELS[actorRole]);
}

/** Demo persona shown as the requester, so the inbox feels like real staff. */
function requesterName(role: UserRole): string {
  switch (role) {
    case "store_manager":
      return "Meera Iyer";
    case "store_keeper":
      return "Anita Sharma";
    case "admin":
      return "Admin";
    case "purchase_manager":
      return "Purchase Manager";
    default:
      return ROLE_LABELS[role];
  }
}

// ---------------------------------------------------------------------------
// Seed requests — demonstration data so both the Purchase Manager inbox and
// the requester history are populated on first load.
// ---------------------------------------------------------------------------

interface SeedLine {
  itemId: string;
  qty: number;
  approved?: boolean;
  rejected?: boolean;
  rejectionReason?: string;
  vendorId?: string;
  remarks?: string;
}

interface SeedRequest {
  code: string;
  store: string;
  priority: ReorderPriority;
  requestedBy: string;
  requestedByRole: UserRole;
  date: string;
  status: ReplenishmentStatus;
  lines: SeedLine[];
  notes?: string;
  reviewRemarks?: string;
  rejectionReason?: string;
}

function buildSeedLine(line: SeedLine): ReplenishmentRequestItem | null {
  const catalogue = useCatalogueStore.getState();
  const item = catalogue.itemsById[line.itemId];
  if (!item) return null;
  const stockItem = useStockStore
    .getState()
    .stockItems.find((s) => s.itemId === line.itemId);
  const pack = item.packs[0];
  const factor = pack && pack.factor > 0 ? pack.factor : 1;
  const preferred = preferredVendorFor({
    itemId: item.id,
    packId: pack?.id,
    itemVendors: item.vendors,
    vendors: useProcurementStore.getState().vendors,
    vendorPrices: useProcurementStore.getState().vendorPrices,
  });

  return {
    id: `repl-item-${line.itemId}-${Math.random().toString(36).slice(2, 7)}`,
    itemId: item.id,
    packId: pack?.id ?? "",
    requestedQty: line.qty,
    requestedPacks: packsForBaseQty(line.qty, factor),
    approvedQty: line.rejected ? 0 : line.qty,
    currentStockAtRequest: stockItem
      ? stockItem.storeStock +
        (stockItem.outletStock["Outlet A"] ?? 0) +
        (stockItem.outletStock["Outlet B"] ?? 0)
      : 0,
    reorderLevelAtRequest: stockItem?.reorderLevel ?? item.reorderLevel,
    dailyConsumptionAtRequest: stockItem?.dailyConsumption ?? 0,
    preferredVendorId: preferred?.id,
    assignedVendorId: line.vendorId,
    status: line.rejected ? "Rejected" : line.approved ? "Approved" : "Pending",
    rejectionReason: line.rejectionReason,
    remarks: line.remarks,
  };
}

function seedRequests(): {
  requests: ReplenishmentRequest[];
  notifications: ReorderNotification[];
} {
  const defs: SeedRequest[] = [
    {
      code: "REQ-1019",
      store: "Main Store",
      priority: "Normal",
      requestedBy: "Anita Sharma",
      requestedByRole: "store_keeper",
      date: "2026-11-20",
      status: "Rejected",
      lines: [{ itemId: "item-35", qty: 4, rejected: true }],
      notes: "Fresh chilli stock is nearly finished.",
      rejectionReason:
        "Q4 pantry budget is frozen for this category. Re-raise in the December cycle.",
    },
    {
      code: "REQ-1021",
      store: "Outlet A",
      priority: "Urgent",
      requestedBy: "Ravi Kumar",
      requestedByRole: "store_keeper",
      date: "2026-11-26",
      status: "Under Review",
      lines: [
        { itemId: "item-18", qty: 40, remarks: "Breakfast service shortfall" },
        { itemId: "item-20", qty: 8, remarks: "Pizza station prep" },
      ],
      notes: "Required before the weekend banquet.",
    },
    {
      code: "REQ-1022",
      store: "Main Store",
      priority: "Normal",
      requestedBy: "Anita Sharma",
      requestedByRole: "store_keeper",
      date: "2026-11-28",
      status: "Pending Review",
      lines: [
        { itemId: "item-9", qty: 12, remarks: "Weekly pantry top-up" },
        { itemId: "item-12", qty: 15, remarks: "Curry base prep" },
      ],
      notes: "Reorder level top-up for the main store.",
    },
    {
      code: "REQ-1023",
      store: "Outlet B",
      priority: "Urgent",
      requestedBy: "Anita Sharma",
      requestedByRole: "store_keeper",
      date: "2026-11-30",
      status: "Under Review",
      lines: [
        { itemId: "item-3", qty: 20, remarks: "Negative stock on brown rice" },
        { itemId: "item-25", qty: 6, remarks: "Salad bar replenishment" },
      ],
      notes: "Outlet B stock is below cover for the weekend covers.",
    },
    {
      code: "REQ-1024",
      store: "Main Store",
      priority: "Normal",
      requestedBy: "Meera Iyer",
      requestedByRole: "store_manager",
      date: "2026-12-01",
      status: "Vendor Selection",
      lines: [
        {
          itemId: "item-6",
          qty: 15,
          approved: true,
          vendorId: "ven-1",
          remarks: "Pasta station",
        },
        {
          itemId: "item-29",
          qty: 8,
          approved: true,
          vendorId: "ven-3",
          remarks: "Roast section",
        },
        {
          itemId: "item-33",
          qty: 5,
          approved: true,
          vendorId: "ven-2",
          remarks: "Citrus garnish",
        },
      ],
      notes: "Monthly staples replenishment.",
      reviewRemarks:
        "Quantities verified against the weekend covers forecast. Split across three suppliers.",
    },
  ];

  const requests: ReplenishmentRequest[] = defs.map((def, index) => {
    const items = def.lines
      .map((line) => buildSeedLine(line))
      .filter((line): line is ReplenishmentRequestItem => line !== null);
    const raisedAt = `${def.date}T09:15:00.000Z`;
    return {
      id: `repl-seed-${index + 1}`,
      code: def.code,
      items,
      requestedBy: def.requestedBy,
      requestedByRole: def.requestedByRole,
      store: def.store,
      priority: def.priority,
      requestedDate: def.date,
      requestedAt: raisedAt,
      status: def.status,
      notes: def.notes,
      reviewRemarks: def.reviewRemarks,
      reviewedBy:
        def.status === "Vendor Selection" || def.status === "Rejected"
          ? "Purchase Manager"
          : undefined,
      reviewedAt:
        def.status === "Vendor Selection" || def.status === "Rejected"
          ? `${def.date}T14:30:00.000Z`
          : undefined,
      rejectionReason: def.rejectionReason,
      audit: [
        auditEntry(
          "Request raised",
          `${def.code} raised with ${items.length} product${items.length === 1 ? "" : "s"} for ${def.store}`,
          def.requestedBy,
          raisedAt
        ),
        ...(def.status !== "Pending Review"
          ? [
              auditEntry(
                "Review started",
                "Purchase Manager opened the request for review",
                "Purchase Manager",
                `${def.date}T14:30:00.000Z`
              ),
            ]
          : []),
        ...(def.status === "Vendor Selection"
          ? [
              auditEntry(
                "Vendor selection started",
                "Approved quantities assigned to vendors",
                "Purchase Manager",
                `${def.date}T15:10:00.000Z`
              ),
            ]
          : []),
        ...(def.status === "Rejected"
          ? [
              auditEntry(
                "Request rejected",
                def.rejectionReason ?? "Rejected by Purchase Manager",
                "Purchase Manager",
                `${def.date}T14:30:00.000Z`
              ),
            ]
          : []),
      ],
    };
  });

  // Seed one historical Fully Ordered request from an existing Purchase Order
  // so the inbox already demonstrates the completed end of the workflow.
  const procurement = useProcurementStore.getState();
  const historicalPo = procurement.purchaseOrders.find(
    (po) => po.id === "po-4" && po.items.length > 0
  );
  if (historicalPo) {
    const historicalItems = historicalPo.items
      .map((li): ReplenishmentRequestItem | null => {
        const item = useCatalogueStore.getState().itemsById[li.itemId];
        if (!item) return null;
        const pack = item.packs.find((p) => p.id === li.packId) ?? item.packs[0];
        const factor = pack && pack.factor > 0 ? pack.factor : 1;
        const stock = useStockStore
          .getState()
          .stockItems.find((s) => s.itemId === li.itemId);
        return {
          id: `repl-item-${li.itemId}-hist`,
          itemId: li.itemId,
          packId: pack?.id ?? li.packId,
          requestedQty: li.orderedQty * factor,
          requestedPacks: li.orderedQty,
          approvedQty: li.orderedQty * factor,
          currentStockAtRequest: stock?.storeStock ?? 0,
          reorderLevelAtRequest: stock?.reorderLevel ?? item.reorderLevel,
          dailyConsumptionAtRequest: stock?.dailyConsumption ?? 0,
          preferredVendorId: historicalPo.vendorId,
          assignedVendorId: historicalPo.vendorId,
          status: "Approved" as const,
          orderedQty: li.orderedQty * factor,
          orderedPacks: li.orderedQty,
          poId: historicalPo.id,
          poCode: historicalPo.poNumber,
        };
      })
      .filter((line): line is ReplenishmentRequestItem => line !== null);

    if (historicalItems.length > 0) {
      requests.push({
        id: "repl-seed-historical",
        code: "REQ-1020",
        items: historicalItems,
        requestedBy: "Meera Iyer",
        requestedByRole: "store_manager",
        store: "Main Store",
        priority: "Normal",
        requestedDate: historicalPo.orderDate,
        requestedAt: `${historicalPo.orderDate}T08:40:00.000Z`,
        status: "Fully Ordered",
        notes: "Historical staples order raised through the reorder workflow.",
        reviewedBy: "Purchase Manager",
        reviewedAt: `${historicalPo.orderDate}T10:00:00.000Z`,
        purchaseOrderIds: [historicalPo.id],
        purchaseOrderCodes: [historicalPo.poNumber],
        audit: [
          auditEntry(
            "Request raised",
            "REQ-1020 raised for Main Store",
            "Meera Iyer",
            `${historicalPo.orderDate}T08:40:00.000Z`
          ),
          auditEntry(
            "Purchase orders placed",
            `Ordered via ${historicalPo.poNumber}`,
            "Purchase Manager",
            `${historicalPo.orderDate}T10:00:00.000Z`
          ),
        ],
      });
    }
  }

  return {
    requests,
    notifications: historicalPo
      ? [
          {
            id: `notif-seed-${historicalPo.id}`,
            requestId: "repl-seed-historical",
            requestCode: "REQ-1020",
            message: `REQ-1020 is fully ordered. Purchase order ${historicalPo.poNumber} has been placed with the vendor.`,
            audienceRole: "store_manager",
            createdAt: `${historicalPo.orderDate}T10:01:00.000Z`,
            read: false,
          },
        ]
      : [],
  };
}

const seed = seedRequests();

export const useReorderStore = create<ReorderState>((set, get) => ({
  requests: seed.requests,
  notifications: seed.notifications,
  counter: 1025,

  setReorderLevel: (itemId, level, actorRole) => {
    const blocked = denied(actorRole, "reorder.setLevel");
    if (blocked) return blocked;
    if (!Number.isFinite(level) || level < 0) {
      return { ok: false, error: "Reorder level must be zero or greater." };
    }
    const si = useStockStore.getState().stockItems.find((s) => s.itemId === itemId);
    if (!si) return { ok: false, error: "Product not found in stock." };

    const rounded = Math.round(level * 100) / 100;
    useStockStore.getState().updateStockItem(itemId, { reorderLevel: rounded });
    // Keep the catalogue record aligned so Module 1 reflects the same level.
    const item = useCatalogueStore.getState().itemsById[itemId];
    if (item) useCatalogueStore.getState().updateItem(itemId, { reorderLevel: rounded });

    return { ok: true, id: itemId };
  },

  raiseRequest: (input, actorRole) => {
    const blocked = denied(actorRole, "reorder.raiseRequest");
    if (blocked) return blocked;
    if (!input.items || input.items.length === 0) {
      return { ok: false, error: "Add at least one product to the request." };
    }

    const catalogue = useCatalogueStore.getState();
    const lines: ReplenishmentRequestItem[] = [];

    for (const line of input.items) {
      const item = catalogue.itemsById[line.itemId];
      if (!item) return { ok: false, error: "Product not found." };
      const qty = Math.round(line.requestedQty * 100) / 100;
      if (!Number.isFinite(qty) || qty <= 0) {
        return {
          ok: false,
          error: `Requested quantity for ${item.name} must be greater than zero.`,
        };
      }

      const duplicate = get().requests.find(
        (r) =>
          ACTIVE_STATUSES.includes(r.status) &&
          r.items.some((ri) => ri.itemId === line.itemId)
      );
      if (duplicate) {
        return {
          ok: false,
          error: `A replenishment request (${duplicate.code}) for ${item.name} is already ${duplicate.status.toLowerCase()}.`,
        };
      }

      const si = useStockStore
        .getState()
        .stockItems.find((s) => s.itemId === line.itemId);
      if (!si) return { ok: false, error: `${item.name} was not found in stock.` };

      const pack = item.packs[0];
      const preferred = preferredVendorFor({
        itemId: item.id,
        packId: pack?.id,
        itemVendors: item.vendors,
        vendors: useProcurementStore.getState().vendors,
        vendorPrices: useProcurementStore.getState().vendorPrices,
      });
      lines.push({
        id: `repl-item-${Date.now()}-${lines.length}`,
        itemId: item.id,
        packId: pack?.id ?? "",
        requestedQty: qty,
        requestedPacks: packsForBaseQty(qty, pack?.factor ?? 1),
        currentStockAtRequest:
          si.storeStock +
          (si.outletStock["Outlet A"] ?? 0) +
          (si.outletStock["Outlet B"] ?? 0),
        reorderLevelAtRequest: si.reorderLevel,
        dailyConsumptionAtRequest: si.dailyConsumption,
        preferredVendorId: preferred?.id,
        status: "Pending",
        remarks: line.remarks?.trim() || undefined,
      });
    }

    const now = new Date();
    const code = `REQ-${get().counter}`;
    const store = input.store?.trim() || "Main Store";
    const request: ReplenishmentRequest = {
      id: `repl-${now.getTime()}`,
      code,
      items: lines,
      requestedBy: requesterName(actorRole),
      requestedByRole: actorRole,
      store,
      priority: input.priority ?? "Normal",
      requestedDate: today(),
      requestedAt: now.toISOString(),
      status: "Pending Review",
      notes: input.notes?.trim() || undefined,
      audit: [
        auditEntry(
          "Request raised",
          `${code} raised with ${lines.length} product${lines.length === 1 ? "" : "s"} for ${store}`,
          ROLE_LABELS[actorRole],
          now.toISOString()
        ),
      ],
    };

    set((s) => ({ requests: [request, ...s.requests], counter: s.counter + 1 }));
    return { ok: true, id: request.id, code };
  },

  markUnderReview: (requestId, actorRole) => {
    const blocked = denied(actorRole, "reorder.review");
    if (blocked) return blocked;
    const request = get().requests.find((r) => r.id === requestId);
    if (!request) return { ok: false, error: "Replenishment request not found." };
    if (request.status !== "Pending Review") {
      return { ok: false, error: "Only Pending Review requests can be taken under review." };
    }
    set((s) => ({
      requests: s.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: "Under Review",
              reviewedBy: ROLE_LABELS[actorRole],
              reviewedAt: new Date().toISOString(),
              audit: [
                ...r.audit,
                latestReviewAudit(
                  "Review started",
                  "Purchase Manager opened the request for review",
                  actorRole
                ),
              ],
            }
          : r
      ),
    }));
    return { ok: true, id: requestId, code: request.code };
  },

  updateItemQty: (requestId, requestItemId, newQty, reason, actorRole) => {
    const blocked = denied(actorRole, "reorder.review");
    if (blocked) return blocked;
    const request = get().requests.find((r) => r.id === requestId);
    if (!request) return { ok: false, error: "Replenishment request not found." };
    if (FINAL_STATUSES.includes(request.status)) {
      return { ok: false, error: `Request ${request.code} is already ${request.status}.` };
    }
    if (!reason.trim()) return { ok: false, error: "A reason is required to change a quantity." };
    const line = request.items.find((i) => i.id === requestItemId);
    if (!line) return { ok: false, error: "Requested product not found." };
    const qty = Math.round(newQty * 100) / 100;
    if (!Number.isFinite(qty) || qty <= 0) {
      return { ok: false, error: "Quantity must be greater than zero." };
    }
    if (qty === line.requestedQty) {
      return { ok: false, error: "Enter a different quantity before saving." };
    }

    const item = useCatalogueStore.getState().itemsById[line.itemId];
    const factor = packFactor(line.packId, line.itemId);
    const actor = ROLE_LABELS[actorRole];

    set((s) => ({
      requests: s.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status:
                r.status === "Pending Review" ? "Under Review" : r.status,
              reviewedBy: r.reviewedBy ?? actor,
              reviewedAt: r.reviewedAt ?? new Date().toISOString(),
              items: r.items.map((i) =>
                i.id === requestItemId
                  ? {
                      ...i,
                      originalRequestedQty: i.originalRequestedQty ?? i.requestedQty,
                      requestedQty: qty,
                      requestedPacks: packsForBaseQty(qty, factor),
                      approvedQty:
                        i.status === "Approved" ? qty : i.approvedQty,
                      lastQuantityChange: {
                        oldQty: i.requestedQty,
                        newQty: qty,
                        reason: reason.trim(),
                        by: actor,
                        at: new Date().toISOString(),
                      },
                    }
                  : i
              ),
              audit: [
                ...r.audit,
                latestReviewAudit(
                  "Quantity changed",
                  `${item?.name ?? line.itemId}: ${line.requestedQty} → ${qty} ${item?.baseUnit ?? "units"} — ${reason.trim()}`,
                  actorRole
                ),
              ],
            }
          : r
      ),
    }));
    return { ok: true, id: requestId, code: request.code };
  },

  addItem: (requestId, input, actorRole) => {
    const blocked = denied(actorRole, "reorder.review");
    if (blocked) return blocked;
    const request = get().requests.find((r) => r.id === requestId);
    if (!request) return { ok: false, error: "Replenishment request not found." };
    if (FINAL_STATUSES.includes(request.status)) {
      return { ok: false, error: `Request ${request.code} is already ${request.status}.` };
    }
    if (!input.reason.trim()) {
      return { ok: false, error: "An audit reason is required to add an item." };
    }
    const item = useCatalogueStore.getState().itemsById[input.itemId];
    if (!item) return { ok: false, error: "Select a catalogue product." };
    if (request.items.some((i) => i.itemId === input.itemId)) {
      return { ok: false, error: `${item.name} is already on this request.` };
    }
    const qty = Math.round(input.requestedQty * 100) / 100;
    if (!Number.isFinite(qty) || qty <= 0) {
      return { ok: false, error: "Quantity must be greater than zero." };
    }
    const si = useStockStore.getState().stockItems.find((s) => s.itemId === item.id);
    if (!si) return { ok: false, error: `${item.name} was not found in stock.` };
    const pack = item.packs[0];
    const preferred = preferredVendorFor({
      itemId: item.id,
      packId: pack?.id,
      itemVendors: item.vendors,
      vendors: useProcurementStore.getState().vendors,
      vendorPrices: useProcurementStore.getState().vendorPrices,
    });
    const newLine: ReplenishmentRequestItem = {
      id: `repl-item-${Date.now()}`,
      itemId: item.id,
      packId: pack?.id ?? "",
      requestedQty: qty,
      requestedPacks: packsForBaseQty(qty, pack?.factor ?? 1),
      currentStockAtRequest:
        si.storeStock +
        (si.outletStock["Outlet A"] ?? 0) +
        (si.outletStock["Outlet B"] ?? 0),
      reorderLevelAtRequest: si.reorderLevel,
      dailyConsumptionAtRequest: si.dailyConsumption,
      preferredVendorId: preferred?.id,
      status: "Pending",
      remarks: input.remarks?.trim() || undefined,
    };
    const actor = ROLE_LABELS[actorRole];

    set((s) => ({
      requests: s.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: r.status === "Pending Review" ? "Under Review" : r.status,
              items: [...r.items, newLine],
              audit: [
                ...r.audit,
                latestReviewAudit(
                  "Item added",
                  `${item.name} added (${qty} ${item.baseUnit}) — ${input.reason.trim()}`,
                  actorRole
                ),
              ],
            }
          : r
      ),
    }));
    return { ok: true, id: requestId, code: request.code };
  },

  removeItem: (requestId, requestItemId, reason, actorRole) => {
    const blocked = denied(actorRole, "reorder.review");
    if (blocked) return blocked;
    const request = get().requests.find((r) => r.id === requestId);
    if (!request) return { ok: false, error: "Replenishment request not found." };
    if (FINAL_STATUSES.includes(request.status)) {
      return { ok: false, error: `Request ${request.code} is already ${request.status}.` };
    }
    if (!reason.trim()) {
      return { ok: false, error: "An audit reason is required to remove an item." };
    }
    if (request.items.length <= 1) {
      return {
        ok: false,
        error: "A request must keep at least one product. Reject the request instead.",
      };
    }
    const line = request.items.find((i) => i.id === requestItemId);
    if (!line) return { ok: false, error: "Requested product not found." };
    const item = useCatalogueStore.getState().itemsById[line.itemId];
    const actor = ROLE_LABELS[actorRole];

    set((s) => ({
      requests: s.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              items: r.items.filter((i) => i.id !== requestItemId),
              audit: [
                ...r.audit,
                latestReviewAudit(
                  "Item removed",
                  `${item?.name ?? line.itemId} removed — ${reason.trim()}`,
                  actorRole
                ),
              ],
            }
          : r
      ),
    }));
    return { ok: true, id: requestId, code: request.code };
  },

  approveItem: (requestId, requestItemId, actorRole) => {
    const blocked = denied(actorRole, "reorder.review");
    if (blocked) return blocked;
    const request = get().requests.find((r) => r.id === requestId);
    if (!request) return { ok: false, error: "Replenishment request not found." };
    if (FINAL_STATUSES.includes(request.status)) {
      return { ok: false, error: `Request ${request.code} is already ${request.status}.` };
    }
    const line = request.items.find((i) => i.id === requestItemId);
    if (!line) return { ok: false, error: "Requested product not found." };
    const item = useCatalogueStore.getState().itemsById[line.itemId];
    const actor = ROLE_LABELS[actorRole];

    set((s) => ({
      requests: s.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status:
                r.status === "Pending Review" ? "Under Review" : r.status,
              reviewedBy: r.reviewedBy ?? actor,
              reviewedAt: r.reviewedAt ?? new Date().toISOString(),
              items: r.items.map((i) =>
                i.id === requestItemId
                  ? {
                      ...i,
                      status: "Approved",
                      approvedQty: i.approvedQty ?? i.requestedQty,
                      rejectionReason: undefined,
                    }
                  : i
              ),
              audit: [
                ...r.audit,
                latestReviewAudit(
                  "Item approved",
                  `${item?.name ?? line.itemId} approved for ${line.approvedQty ?? line.requestedQty} ${item?.baseUnit ?? "units"}`,
                  actorRole
                ),
              ],
            }
          : r
      ),
    }));
    return { ok: true, id: requestId, code: request.code };
  },

  rejectItem: (requestId, requestItemId, reason, actorRole) => {
    const blocked = denied(actorRole, "reorder.review");
    if (blocked) return blocked;
    const request = get().requests.find((r) => r.id === requestId);
    if (!request) return { ok: false, error: "Replenishment request not found." };
    if (FINAL_STATUSES.includes(request.status)) {
      return { ok: false, error: `Request ${request.code} is already ${request.status}.` };
    }
    if (!reason.trim()) return { ok: false, error: "A rejection reason is required." };
    const line = request.items.find((i) => i.id === requestItemId);
    if (!line) return { ok: false, error: "Requested product not found." };
    const item = useCatalogueStore.getState().itemsById[line.itemId];
    const actor = ROLE_LABELS[actorRole];

    set((s) => ({
      requests: s.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status:
                r.status === "Pending Review" ? "Under Review" : r.status,
              reviewedBy: r.reviewedBy ?? actor,
              reviewedAt: r.reviewedAt ?? new Date().toISOString(),
              items: r.items.map((i) =>
                i.id === requestItemId
                  ? {
                      ...i,
                      status: "Rejected",
                      approvedQty: 0,
                      rejectionReason: reason.trim(),
                    }
                  : i
              ),
              audit: [
                ...r.audit,
                latestReviewAudit(
                  "Item rejected",
                  `${item?.name ?? line.itemId} rejected — ${reason.trim()}`,
                  actorRole
                ),
              ],
            }
          : r
      ),
    }));
    return { ok: true, id: requestId, code: request.code };
  },

  setItemVendor: (requestId, requestItemId, vendorId, actorRole) => {
    const blocked = denied(actorRole, "reorder.review");
    if (blocked) return blocked;
    const request = get().requests.find((r) => r.id === requestId);
    if (!request) return { ok: false, error: "Replenishment request not found." };
    if (request.status === "Rejected" || request.status === "Fully Ordered") {
      return { ok: false, error: `Request ${request.code} is already ${request.status}.` };
    }
    const vendor = useProcurementStore.getState().vendors.find((v) => v.id === vendorId);
    if (!vendor) return { ok: false, error: "Select a vendor." };
    const line = request.items.find((i) => i.id === requestItemId);
    if (!line) return { ok: false, error: "Requested product not found." };
    if (line.status === "Rejected") {
      return { ok: false, error: "Rejected items cannot be assigned to a vendor." };
    }
    const item = useCatalogueStore.getState().itemsById[line.itemId];
    const actor = ROLE_LABELS[actorRole];

    set((s) => ({
      requests: s.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status:
                r.status === "Pending Review" || r.status === "Under Review"
                  ? "Vendor Selection"
                  : r.status,
              reviewedBy: r.reviewedBy ?? actor,
              reviewedAt: r.reviewedAt ?? new Date().toISOString(),
              items: r.items.map((i) =>
                i.id === requestItemId ? { ...i, assignedVendorId: vendorId } : i
              ),
              audit: [
                ...r.audit,
                latestReviewAudit(
                  "Vendor assigned",
                  `${item?.name ?? line.itemId} → ${vendor.name}`,
                  actorRole
                ),
              ],
            }
          : r
      ),
    }));
    return { ok: true, id: requestId, code: request.code };
  },

  applyVendorToAll: (requestId, vendorId, actorRole) => {
    const blocked = denied(actorRole, "reorder.review");
    if (blocked) return blocked;
    const request = get().requests.find((r) => r.id === requestId);
    if (!request) return { ok: false, error: "Replenishment request not found." };
    if (request.status === "Rejected" || request.status === "Fully Ordered") {
      return { ok: false, error: `Request ${request.code} is already ${request.status}.` };
    }
    const vendor = useProcurementStore.getState().vendors.find((v) => v.id === vendorId);
    if (!vendor) return { ok: false, error: "Select a vendor." };
    const targetCount = request.items.filter((i) => i.status !== "Rejected").length;
    if (targetCount === 0) {
      return { ok: false, error: "There are no reviewable items to assign." };
    }
    const actor = ROLE_LABELS[actorRole];

    set((s) => ({
      requests: s.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status:
                r.status === "Pending Review" || r.status === "Under Review"
                  ? "Vendor Selection"
                  : r.status,
              reviewedBy: r.reviewedBy ?? actor,
              reviewedAt: r.reviewedAt ?? new Date().toISOString(),
              items: r.items.map((i) =>
                i.status === "Rejected" ? i : { ...i, assignedVendorId: vendorId }
              ),
              audit: [
                ...r.audit,
                latestReviewAudit(
                  "Vendor assigned to all items",
                  `${targetCount} item${targetCount === 1 ? "" : "s"} assigned to ${vendor.name}`,
                  actorRole
                ),
              ],
            }
          : r
      ),
    }));
    return { ok: true, id: requestId, code: request.code };
  },

  setRequestRemarks: (requestId, remarks, actorRole) => {
    const blocked = denied(actorRole, "reorder.review");
    if (blocked) return blocked;
    const request = get().requests.find((r) => r.id === requestId);
    if (!request) return { ok: false, error: "Replenishment request not found." };
    const actor = ROLE_LABELS[actorRole];

    set((s) => ({
      requests: s.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              reviewRemarks: remarks.trim() || undefined,
              audit: [
                ...r.audit,
                latestReviewAudit(
                  "Request remarks updated",
                  remarks.trim() || "Remarks cleared",
                  actorRole
                ),
              ],
            }
          : r
      ),
    }));
    return { ok: true, id: requestId, code: request.code };
  },

  rejectRequest: (requestId, reason, actorRole) => {
    const blocked = denied(actorRole, "reorder.review");
    if (blocked) return blocked;
    const request = get().requests.find((r) => r.id === requestId);
    if (!request) return { ok: false, error: "Replenishment request not found." };
    if (request.status === "Fully Ordered" || request.status === "Partially Ordered") {
      return {
        ok: false,
        error: "A request that already generated Purchase Orders cannot be rejected.",
      };
    }
    if (!reason.trim()) return { ok: false, error: "A rejection reason is required." };

    set((s) => ({
      requests: s.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: "Rejected",
              rejectionReason: reason.trim(),
              reviewedBy: ROLE_LABELS[actorRole],
              reviewedAt: new Date().toISOString(),
              audit: [
                ...r.audit,
                latestReviewAudit("Request rejected", reason.trim(), actorRole),
              ],
            }
          : r
      ),
    }));
    return { ok: true, id: requestId, code: request.code };
  },

  placeOrders: (requestId, input, actorRole) => {
    const blocked = denied(actorRole, "reorder.review");
    if (blocked) return blocked;
    const request = get().requests.find((r) => r.id === requestId);
    if (!request) return { ok: false, error: "Replenishment request not found." };
    if (request.status !== "Under Review" && request.status !== "Vendor Selection") {
      return {
        ok: false,
        error:
          request.status === "Pending Review"
            ? "Start reviewing the request before creating a Purchase Order."
            : `Request ${request.code} is already ${request.status}.`,
      };
    }

    const pendingItems = request.items.filter((i) => i.status === "Pending");
    if (pendingItems.length > 0) {
      return {
        ok: false,
        error: "Approve or reject every requested item before creating Purchase Orders.",
      };
    }
    const approvedItems = request.items.filter((i) => i.status === "Approved");
    if (approvedItems.length === 0) {
      return { ok: false, error: "Approve at least one item before creating a Purchase Order." };
    }
    const missingVendor = approvedItems.find((i) => !i.assignedVendorId);
    if (missingVendor) {
      const item = useCatalogueStore.getState().itemsById[missingVendor.itemId];
      return {
        ok: false,
        error: `Select a vendor for ${item?.name ?? "every approved item"} before creating POs.`,
      };
    }

    const catalogue = useCatalogueStore.getState();
    const procurement = useProcurementStore.getState();
    const lines = approvedItems.map((ri) => {
      const item = catalogue.itemsById[ri.itemId];
      const pack =
        item?.packs.find((p) => p.id === ri.packId) ?? item?.packs[0];
      if (!item || !pack) return null;
      const factor = pack.factor > 0 ? pack.factor : 1;
      const qty = ri.approvedQty ?? ri.requestedQty;
      return {
        ri,
        item,
        pack,
        factor,
        packs: packsForBaseQty(qty, factor),
        unitPrice: vendorUnitPrice(
          ri.assignedVendorId!,
          ri.itemId,
          pack.id,
          factor
        ),
      };
    });
    if (lines.some((line) => line === null)) {
      return { ok: false, error: "One or more products no longer exist in the catalogue." };
    }
    const validLines = lines as NonNullable<(typeof lines)[number]>[];

    const notes = input.notes?.trim();
    const created = procurement.createMultiItemRequest(
      {
        department: request.store,
        priority: request.priority === "Urgent" ? "Urgent" : "Normal",
        items: validLines.map((line) => ({
          itemId: line.item.id,
          packId: line.pack.id,
          requestedQty: line.packs,
          remarks: line.ri.remarks,
        })),
        notes: `Reorder request ${request.code}${notes ? ` · ${notes}` : ""}`,
      },
      actorRole
    );
    if (!created.ok || !created.id) {
      return { ok: false, error: created.error ?? "Could not create the purchase requisition." };
    }

    const requisition = useProcurementStore
      .getState()
      .purchaseRequests.find((r) => r.id === created.id);
    if (!requisition || requisition.items.length !== validLines.length) {
      return { ok: false, error: "Could not read the created requisition lines." };
    }

    // Attach the selected vendors to the requisition lines used by the PO flow.
    useProcurementStore.setState((s) => ({
      purchaseRequests: s.purchaseRequests.map((r) =>
        r.id === created.id
          ? {
              ...r,
              vendorId: validLines[0].ri.assignedVendorId ?? r.vendorId,
              items: r.items.map((li, index) => ({
                ...li,
                assignedVendorId: validLines[index].ri.assignedVendorId,
                approvedQty: validLines[index].packs,
                quotedUnitPrice: validLines[index].unitPrice,
              })),
            }
          : r
      ),
    }));

    const expectedDeliveryDate = input.expectedDeliveryDate || addDays(today(), 7);
    const poResult = procurement.generatePurchaseOrdersFromRequisition(
      created.id,
      validLines.map((line, index) => ({
        requisitionItemId: requisition.items[index].id,
        vendorId: line.ri.assignedVendorId!,
        orderedQty: line.packs,
        unitPrice: line.unitPrice,
      })),
      expectedDeliveryDate,
      `Created from reorder request ${request.code}${notes ? ` · ${notes}` : ""}`,
      actorRole
    );
    if (!poResult.ok) {
      return { ok: false, error: poResult.error ?? "Could not create the Purchase Orders." };
    }

    const poIds = poResult.ids ?? [];
    const poCodes = poResult.code ? poResult.code.split(", ") : [];
    const now = new Date().toISOString();

    // Mark the generated POs as Ordered and keep the originating request link.
    useProcurementStore.setState((s) => ({
      purchaseOrders: s.purchaseOrders.map((po) =>
        poIds.includes(po.id)
          ? {
              ...po,
              status: "Ordered" as const,
              reorderRequestId: request.id,
              reorderRequestCode: request.code,
            }
          : po
      ),
      auditLogs: [
        {
          id: `log-${Date.now()}-reorder`,
          entityType: "purchase_order",
          entityId: poIds[0] ?? created.id,
          action: "Purchase Order Placed from Reorder Request",
          actorRole,
          details: `${poCodes.join(", ")} created from ${request.code} for ${request.store}`,
          createdAt: now,
        },
        ...s.auditLogs,
      ],
    }));

    const nextStatus: ReplenishmentStatus = request.items.some(
      (i) => i.status === "Rejected"
    )
      ? "Partially Ordered"
      : "Fully Ordered";

    const updatedItems = request.items.map((ri) => {
      const index = validLines.findIndex((line) => line.ri.id === ri.id);
      if (index === -1) return ri;
      const line = validLines[index];
      const po = useProcurementStore
        .getState()
        .purchaseOrders.find(
          (p) =>
            poIds.includes(p.id) &&
            p.items.some((pi) => pi.itemId === ri.itemId)
        );
      return {
        ...ri,
        orderedQty: line.packs * line.factor,
        orderedPacks: line.packs,
        poId: po?.id,
        poCode: po?.poNumber,
      };
    });

    set((s) => ({
      requests: s.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: nextStatus,
              requisitionId: created.id,
              requisitionCode: created.code,
              purchaseOrderIds: poIds,
              purchaseOrderCodes: poCodes,
              reviewedBy: ROLE_LABELS[actorRole],
              reviewedAt: now,
              items: updatedItems,
              audit: [
                ...r.audit,
                auditEntry(
                  "Purchase orders placed",
                  `${poCodes.join(", ")} created for ${validLines.length} approved item${validLines.length === 1 ? "" : "s"} · delivery ${expectedDeliveryDate}`,
                  ROLE_LABELS[actorRole],
                  now
                ),
              ],
            }
          : r
      ),
      notifications: [
        {
          id: `notif-${Date.now()}`,
          requestId,
          requestCode: request.code,
          message: `${request.code} is ${nextStatus.toLowerCase()}. Purchase order${poCodes.length === 1 ? "" : "s"} ${poCodes.join(", ")} placed by the Purchase Manager.`,
          audienceRole: request.requestedByRole,
          createdAt: now,
          read: false,
        },
        ...s.notifications,
      ],
    }));

    return {
      ok: true,
      id: poIds[0],
      code: poCodes.join(", "),
      ids: poIds,
    };
  },

  activeRequestFor: (itemId) =>
    get().requests.find(
      (r) =>
        ACTIVE_STATUSES.includes(r.status) &&
        r.items.some((i) => i.itemId === itemId)
    ),

  markNotificationRead: (notificationId) =>
    set((s) => ({
      notifications: s.notifications.map((n) =>
        n.id === notificationId ? { ...n, read: true } : n
      ),
    })),
}));
