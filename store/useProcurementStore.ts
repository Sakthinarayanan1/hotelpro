"use client";

import { create } from "zustand";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import {
  initialAuditLogs,
  initialCreditNotes,
  initialDuplicatePairs,
  initialPayments,
  initialPurchaseOrders,
  initialPurchaseRequests,
  initialStockIns,
  initialVendorBills,
  initialVendorPrices,
  initialVendors,
} from "@/lib/procurement-mock-data";
import {
  computeBillFinancials,
  computeBillVariance,
  formatRoleLabel,
  round2,
} from "@/lib/procurement-utils";
import { poAcceptedValue, poReceiptEntries } from "@/lib/receipt-utils";
import { useStockStore } from "@/store/useStockStore";
import {
  canPerform,
  PERMISSION_LABELS,
  type PermissionAction,
} from "@/lib/permissions";
import { UserRole } from "@/types";
import {
  AuditLogEntry,
  CreditNote,
  CreditNoteReasonType,
  DamageReason,
  DuplicateBillResolution,
  PaymentMode,
  PurchaseOrder,
  PurchaseOrderItem,
  PurchaseOrderStatus,
  PurchaseRequest,
  PurchaseRequestStatus,
  PurchaseRequisitionItem,
  RequisitionPriority,
  StockInEntry,
  Vendor,
  VendorBill,
  VendorPayment,
  VendorProductPrice,
} from "@/types/procurement";

export interface ActionResult {
  ok: boolean;
  error?: string;
  id?: string;
  code?: string;
  ids?: string[];
}

export interface RequisitionLineInput {
  itemId: string;
  packId: string;
  requestedQty: number;
  remarks?: string;
}

export interface CreateMultiItemRequestInput {
  department: string;
  priority: RequisitionPriority;
  items: RequisitionLineInput[];
  notes?: string;
  asDraft?: boolean;
}

export interface DirectPOLineInput {
  itemId: string;
  packId: string;
  orderedQty: number;
  unitPrice: number;
  remarks?: string;
}

export interface CreateDirectPOInput {
  vendorId: string;
  items: DirectPOLineInput[];
  expectedDeliveryDate: string;
  paymentTerms: string;
  remarks?: string;
}

export interface RequisitionVendorAllocation {
  requisitionItemId: string;
  vendorId: string;
  orderedQty: number;
  unitPrice: number;
}

export interface ReceivePurchaseOrderLineInput {
  poItemId: string;
  receivedQty: number;
  /** Damaged / unusable packs found during physical inspection */
  damagedQty?: number;
  damageReason?: DamageReason;
  damageRemarks?: string;
  damagePhotoName?: string;
  inspectionRemarks?: string;
  receivedUnitPrice: number;
  /** Qty already received when the receiving screen was opened (duplicate/stale guard) */
  expectedPreviouslyReceivedQty?: number;
  remarks?: string;
  isSubstituted?: boolean;
  substitutedBrand?: string;
  substitutedPackSize?: string;
  substitutedFactor?: number;
  substitutionReason?: string;
}

export interface ReceivePurchaseOrderInput {
  poId: string;
  receivedDate: string;
  challanNumber?: string;
  notes?: string;
  lines: ReceivePurchaseOrderLineInput[];
}

export interface ReceiptDraft {
  poId: string;
  receivedDate: string;
  challanNumber?: string;
  notes?: string;
  lines: ReceivePurchaseOrderLineInput[];
  savedAt: string;
  savedBy: string;
}

export interface SaveReceiptDraftInput {
  poId: string;
  receivedDate: string;
  challanNumber?: string;
  notes?: string;
  lines: ReceivePurchaseOrderLineInput[];
}

interface ReceiveOrderLineInput {
  poId: string;
  poItemId: string;
  receivedQty: number;
  receivedUnitPrice: number;
  receivedDate: string;
  challanNumber?: string;
  notes?: string;
  isSubstituted?: boolean;
  substitutedBrand?: string;
  substitutedPackSize?: string;
  substitutedFactor?: number;
  substitutionReason?: string;
}

interface ReceiveGoodsInput {
  requestId: string;
  receivedQty: number;
  receivedUnitPrice: number;
  receivedDate: string;
  challanNumber?: string;
  notes?: string;
  isSubstituted?: boolean;
  substitutedBrand?: string;
  substitutedPackSize?: string;
  substitutedFactor?: number;
  substitutionReason?: string;
}

interface DirectStockInInput {
  itemId: string;
  packId: string;
  vendorId: string;
  receivedQty: number;
  receivedUnitPrice: number;
  receivedDate: string;
  challanNumber?: string;
  notes?: string;
}

interface CreatePOBillInput {
  poId: string;
  billNumber: string;
  billDate: string;
  dueDate: string;
  billedAmount: number;
  notes?: string;
}

interface RecordPaymentInput {
  billId: string;
  amount: number;
  paymentDate: string;
  mode: PaymentMode;
  reference: string;
  notes?: string;
}

interface CreateCreditNoteInput {
  billId: string;
  date: string;
  reasonType: CreditNoteReasonType;
  reason: string;
  amount: number;
  refundRecorded: boolean;
  refundMode?: PaymentMode;
  refundReference?: string;
}

interface ProcurementState {
  vendors: Vendor[];
  vendorPrices: VendorProductPrice[];
  purchaseRequests: PurchaseRequest[];
  purchaseOrders: PurchaseOrder[];
  stockIns: StockInEntry[];
  /** In-progress receipts saved by the Store Keeper — no stock effect */
  receiptDrafts: ReceiptDraft[];
  bills: VendorBill[];
  payments: VendorPayment[];
  creditNotes: CreditNote[];
  duplicatePairs: DuplicateBillResolution[];
  auditLogs: AuditLogEntry[];

  // Multi-item Requisition & PO Actions
  createMultiItemRequest: (
    input: CreateMultiItemRequestInput,
    actorRole: UserRole
  ) => ActionResult;

  // Backward-compatible single-item wrapper
  createPurchaseRequest: (
    input: {
      itemId: string;
      packId: string;
      vendorId: string;
      requestedQty: number;
      notes?: string;
    },
    actorRole: UserRole
  ) => ActionResult;

  submitDraftRequisition: (requestId: string, actorRole: UserRole) => ActionResult;

  editRequisitionItemQty: (
    requestId: string,
    requisitionItemId: string,
    newQty: number,
    reason: string,
    actorRole: UserRole
  ) => ActionResult;

  reviewRequisition: (
    requestId: string,
    decision: "Approved" | "Partially Approved" | "Rejected",
    approvedItemIds: string[],
    rejectionReason: string,
    actorRole: UserRole
  ) => ActionResult;

  generatePurchaseOrdersFromRequisition: (
    requestId: string,
    allocations: RequisitionVendorAllocation[],
    expectedDeliveryDate: string,
    remarks: string,
    actorRole: UserRole
  ) => ActionResult;

  createDirectPurchaseOrder: (
    input: CreateDirectPOInput,
    actorRole: UserRole
  ) => ActionResult;

  updatePurchaseOrderStatus: (
    poId: string,
    status: PurchaseOrderStatus,
    actorRole: UserRole
  ) => ActionResult;

  receiveOrderLine: (input: ReceiveOrderLineInput, actorRole: UserRole) => ActionResult;

  receivePurchaseOrder: (
    input: ReceivePurchaseOrderInput,
    actorRole: UserRole
  ) => ActionResult;

  saveReceiptDraft: (input: SaveReceiptDraftInput, actorRole: UserRole) => ActionResult;

  clearReceiptDraft: (poId: string) => void;

  // Legacy / existing P3-P14 actions
  submitQuotation: (
    requestId: string,
    quotedUnitPrice: number,
    actorRole: UserRole
  ) => ActionResult;

  receiveGoods: (input: ReceiveGoodsInput, actorRole: UserRole) => ActionResult;

  createDirectStockIn: (
    input: DirectStockInInput,
    actorRole: UserRole
  ) => ActionResult;

  createVendorBillForPurchaseOrder: (
    input: CreatePOBillInput,
    actorRole: UserRole
  ) => ActionResult;

  approveBill: (
    billId: string,
    overrideReason: string | undefined,
    actorRole: UserRole
  ) => ActionResult;

  cancelBill: (
    billId: string,
    cancelReason: string,
    actorRole: UserRole
  ) => ActionResult;

  recordPayment: (input: RecordPaymentInput, actorRole: UserRole) => ActionResult;

  voidDuplicateBill: (
    pairId: string,
    billIdToVoid: string,
    voidReason: string,
    actorRole: UserRole
  ) => ActionResult;

  keepDuplicateBill: (
    pairId: string,
    note: string,
    actorRole: UserRole
  ) => ActionResult;

  createCreditNote: (
    input: CreateCreditNoteInput,
    actorRole: UserRole
  ) => ActionResult;

  addVendor: (
    input: Omit<Vendor, "id" | "code" | "createdAt">,
    actorRole: UserRole
  ) => ActionResult;

  updateVendor: (
    vendorId: string,
    data: Partial<Omit<Vendor, "id" | "code" | "createdAt">>,
    actorRole: UserRole
  ) => ActionResult;

  upsertVendorProductPrice: (
    input: {
      vendorId: string;
      itemId: string;
      packId: string;
      unitPrice: number;
      notes?: string;
    },
    actorRole: UserRole
  ) => ActionResult;

  removeVendorProductPrice: (priceId: string, actorRole: UserRole) => void;
}

function nextCode(prefix: string, existingCodes: string[]): string {
  let maxNum = 0;
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`^${escaped}(\\d+)$`);
  for (const c of existingCodes) {
    const m = c.match(re);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(4, "0")}`;
}

function getPackFactor(itemId: string, packId: string): number {
  const item = useCatalogueStore.getState().itemsById[itemId];
  const pack = item?.packs.find((p) => p.id === packId);
  return pack && pack.factor > 0 ? pack.factor : 1;
}

function rollUpRequisitionStatus(
  req: PurchaseRequest,
  allOrders: PurchaseOrder[]
): PurchaseRequestStatus {
  if (req.status === "Rejected" || req.status === "Draft" || req.status === "Cancelled") {
    return req.status;
  }
  const linkedOrders = allOrders.filter(
    (o) => o.requestId === req.id && o.status !== "Cancelled"
  );
  if (linkedOrders.length === 0) return req.status;

  const allCompleted = req.items.every((li) => {
    if (li.status === "Rejected") return true;
    const target = li.approvedQty ?? li.requestedQty;
    const poItems = linkedOrders.flatMap((o) =>
      o.items.filter((pi) => pi.requisitionItemId === li.id)
    );
    const totalRec = poItems.reduce((s, pi) => s + pi.receivedQty, 0);
    return totalRec >= target;
  });
  if (allCompleted) return "Completed";

  const allOrdered = req.items.every((li) => {
    if (li.status === "Rejected") return true;
    const target = li.approvedQty ?? li.requestedQty;
    return li.orderedQty >= target;
  });
  return allOrdered ? "Ordered" : "Partially Ordered";
}

/** Mutation-boundary authorization: the API-level check for this app. */
function authorizationError(
  role: UserRole,
  action: PermissionAction
): ActionResult | null {
  if (canPerform(role, action)) return null;
  return {
    ok: false,
    error: `Access denied: ${formatRoleLabel(role)} is not permitted to ${PERMISSION_LABELS[action]}.`,
  };
}

export const useProcurementStore = create<ProcurementState>((set, get) => ({
  vendors: initialVendors,
  vendorPrices: initialVendorPrices,
  purchaseRequests: initialPurchaseRequests,
  purchaseOrders: initialPurchaseOrders,
  stockIns: initialStockIns,
  receiptDrafts: [],
  bills: initialVendorBills,
  payments: initialPayments,
  creditNotes: initialCreditNotes,
  duplicatePairs: initialDuplicatePairs,
  auditLogs: initialAuditLogs,

  createMultiItemRequest: (input, actorRole) => {
    const denied = authorizationError(actorRole, "pr.create");
    if (denied) return denied;
    if (!input.department.trim()) {
      return { ok: false, error: "Please select a requesting department or store." };
    }
    if (!input.items || input.items.length === 0) {
      return { ok: false, error: "Please add at least one product to the requisition." };
    }
    for (const line of input.items) {
      if (!line.itemId || !line.packId || !(line.requestedQty > 0)) {
        return { ok: false, error: "Every product line must have a valid pack and quantity > 0." };
      }
    }

    const now = new Date();
    const code = nextCode(
      "REQ_",
      get().purchaseRequests.map((r) => r.code)
    );
    const id = `pr-${Date.now()}`;
    const lineItems: PurchaseRequisitionItem[] = input.items.map((line, idx) => ({
      id: `pri-${Date.now()}-${idx}`,
      itemId: line.itemId,
      packId: line.packId,
      requestedQty: line.requestedQty,
      orderedQty: 0,
      remarks: line.remarks?.trim() || undefined,
      status: "Pending",
    }));

    const totalQty = lineItems.reduce((s, l) => s + l.requestedQty, 0);
    const status: PurchaseRequestStatus = input.asDraft ? "Draft" : "Pending Review";

    const newReq: PurchaseRequest = {
      id,
      code,
      department: input.department,
      priority: input.priority,
      items: lineItems,
      itemId: lineItems[0].itemId,
      packId: lineItems[0].packId,
      vendorId: "",
      requestedQty: totalQty,
      requestedDate: now.toISOString().slice(0, 10),
      status,
      notes: input.notes?.trim() || undefined,
      createdBy: formatRoleLabel(actorRole),
      createdByRole: actorRole,
      createdAt: now.toISOString(),
      quantityEditHistory: [],
    };

    set((s) => ({
      purchaseRequests: [newReq, ...s.purchaseRequests],
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          entityType: "request",
          entityId: id,
          action: input.asDraft ? "Requisition Saved as Draft" : "Multi-Item Requisition Submitted",
          actorRole,
          details: `${code} (${input.department}) created with ${lineItems.length} products (${totalQty} packs)`,
          createdAt: now.toISOString(),
        },
        ...s.auditLogs,
      ],
    }));

    return { ok: true, id, code };
  },

  createPurchaseRequest: (input, actorRole) => {
    const res = get().createMultiItemRequest(
      {
        department: actorRole === "chef" ? "Main Kitchen" : "Main Store",
        priority: "Normal",
        items: [
          {
            itemId: input.itemId,
            packId: input.packId,
            requestedQty: input.requestedQty,
            remarks: input.notes,
          },
        ],
        notes: input.notes,
      },
      actorRole
    );
    if (res.ok && res.id && input.vendorId) {
      set((s) => ({
        purchaseRequests: s.purchaseRequests.map((r) =>
          r.id === res.id ? { ...r, vendorId: input.vendorId } : r
        ),
      }));
    }
    return res;
  },

  submitDraftRequisition: (requestId, actorRole) => {
    const denied = authorizationError(actorRole, "pr.create");
    if (denied) return denied;
    const req = get().purchaseRequests.find((r) => r.id === requestId);
    if (!req) return { ok: false, error: "Requisition not found." };
    if (req.status !== "Draft") {
      return { ok: false, error: "Only Draft requisitions can be submitted." };
    }
    const now = new Date().toISOString();
    set((s) => ({
      purchaseRequests: s.purchaseRequests.map((r) =>
        r.id === requestId ? { ...r, status: "Pending Review" } : r
      ),
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          entityType: "request",
          entityId: requestId,
          action: "Requisition Submitted",
          actorRole,
          details: `${req.code} submitted for Purchase Manager review`,
          createdAt: now,
        },
        ...s.auditLogs,
      ],
    }));
    return { ok: true, id: requestId, code: req.code };
  },

  editRequisitionItemQty: (requestId, requisitionItemId, newQty, reason, actorRole) => {
    const denied = authorizationError(actorRole, "pr.review");
    if (denied) return denied;
    const req = get().purchaseRequests.find((r) => r.id === requestId);
    if (!req) return { ok: false, error: "Requisition not found." };
    if (!Number.isFinite(newQty) || newQty <= 0) {
      return { ok: false, error: "Quantity must be greater than zero." };
    }
    const line = req.items.find((i) => i.id === requisitionItemId);
    if (!line) return { ok: false, error: "Line item not found." };

    const item = useCatalogueStore.getState().itemsById[line.itemId];
    const oldQty = line.approvedQty ?? line.requestedQty;
    const now = new Date().toISOString();

    set((s) => ({
      purchaseRequests: s.purchaseRequests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              items: r.items.map((li) =>
                li.id === requisitionItemId ? { ...li, approvedQty: newQty } : li
              ),
              quantityEditHistory: [
                {
                  id: `qe-${Date.now()}`,
                  requisitionItemId,
                  itemName: item?.name ?? line.itemId,
                  oldQty,
                  newQty,
                  editedBy: formatRoleLabel(actorRole),
                  editedAt: now,
                  reason: reason.trim() || "Adjusted by Purchase Manager",
                },
                ...(r.quantityEditHistory ?? []),
              ],
            }
          : r
      ),
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          entityType: "request",
          entityId: requestId,
          action: "Requisition Quantity Edited",
          actorRole,
          details: `${req.code}: ${item?.name ?? line.itemId} adjusted from ${oldQty} to ${newQty} packs`,
          createdAt: now,
        },
        ...s.auditLogs,
      ],
    }));
    return { ok: true };
  },

  reviewRequisition: (requestId, decision, approvedItemIds, rejectionReason, actorRole) => {
    const denied = authorizationError(actorRole, "pr.review");
    if (denied) return denied;
    const req = get().purchaseRequests.find((r) => r.id === requestId);
    if (!req) return { ok: false, error: "Requisition not found." };
    if (decision === "Rejected" && !rejectionReason.trim()) {
      return { ok: false, error: "Rejection reason is mandatory." };
    }
    if (decision !== "Rejected" && approvedItemIds.length === 0) {
      return { ok: false, error: "Select at least one item to approve." };
    }

    const now = new Date().toISOString();
    const approvedSet = new Set(approvedItemIds);

    set((s) => ({
      purchaseRequests: s.purchaseRequests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: decision,
              rejectionReason: decision === "Rejected" ? rejectionReason.trim() : undefined,
              reviewedBy: formatRoleLabel(actorRole),
              reviewedAt: now,
              items: r.items.map((li) => {
                if (decision === "Rejected") {
                  return { ...li, status: "Rejected", approvedQty: 0 };
                }
                if (approvedSet.has(li.id)) {
                  return {
                    ...li,
                    status: "Approved",
                    approvedQty: li.approvedQty ?? li.requestedQty,
                  };
                }
                return { ...li, status: "Rejected", approvedQty: 0 };
              }),
            }
          : r
      ),
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          entityType: "request",
          entityId: requestId,
          action: `Requisition ${decision}`,
          actorRole,
          details: `${req.code} marked ${decision}${rejectionReason.trim() ? `: ${rejectionReason.trim()}` : ""}`,
          createdAt: now,
        },
        ...s.auditLogs,
      ],
    }));

    return { ok: true, id: requestId, code: req.code };
  },

  generatePurchaseOrdersFromRequisition: (
    requestId,
    allocations,
    expectedDeliveryDate,
    remarks,
    actorRole
  ) => {
    const req = get().purchaseRequests.find((r) => r.id === requestId);
    if (!req) return { ok: false, error: "Requisition not found." };
    const denied = authorizationError(actorRole, "po.create");
    if (denied) return denied;
    if (allocations.length === 0) {
      return { ok: false, error: "Assign a vendor and price to at least one item." };
    }

    // Group allocations by vendorId -> creates one PO per vendor
    const byVendor = new Map<string, RequisitionVendorAllocation[]>();
    for (const alloc of allocations) {
      if (!alloc.vendorId || !(alloc.orderedQty > 0) || !(alloc.unitPrice > 0)) {
        return { ok: false, error: "All selected items require a vendor, quantity > 0, and unit price > 0." };
      }
      const list = byVendor.get(alloc.vendorId) ?? [];
      list.push(alloc);
      byVendor.set(alloc.vendorId, list);
    }

    const now = new Date();
    const existingPoCodes = get().purchaseOrders.map((p) => p.poNumber);
    const createdPOs: PurchaseOrder[] = [];
    const newLogs: AuditLogEntry[] = [];
    const lineUpdates = new Map<string, { vendorId: string; unitPrice: number; poId: string; addedQty: number }>();

    let offset = 0;
    byVendor.forEach((vendorAllocs, vendorId) => {
      const poNumber = nextCode("PO_", [...existingPoCodes, ...createdPOs.map((p) => p.poNumber)]);
      const poId = `po-${Date.now()}-${offset++}`;
      const vendor = get().vendors.find((v) => v.id === vendorId);

      const poItems: PurchaseOrderItem[] = vendorAllocs.map((a, idx) => {
        const reqItem = req.items.find((li) => li.id === a.requisitionItemId)!;
        lineUpdates.set(a.requisitionItemId, {
          vendorId,
          unitPrice: round2(a.unitPrice),
          poId,
          addedQty: a.orderedQty,
        });
        return {
          id: `poi-${Date.now()}-${offset}-${idx}`,
          requisitionItemId: a.requisitionItemId,
          itemId: reqItem.itemId,
          packId: reqItem.packId,
          orderedQty: a.orderedQty,
          receivedQty: 0,
          unitPrice: round2(a.unitPrice),
          lineTotal: round2(a.orderedQty * a.unitPrice),
          remarks: reqItem.remarks,
        };
      });

      const subtotal = round2(poItems.reduce((s, pi) => s + pi.lineTotal, 0));
      const po: PurchaseOrder = {
        id: poId,
        poNumber,
        sourceType: "requisition",
        requestId: req.id,
        requestCode: req.code,
        vendorId,
        items: poItems,
        subtotal,
        totalAmount: subtotal,
        orderDate: now.toISOString().slice(0, 10),
        expectedDeliveryDate: expectedDeliveryDate || now.toISOString().slice(0, 10),
        paymentTerms: vendor?.paymentTerms ?? "Net 30",
        remarks: remarks.trim() || undefined,
        status: "Placed",
        createdBy: formatRoleLabel(actorRole),
        createdByRole: actorRole,
        createdAt: now.toISOString(),
      };
      createdPOs.push(po);
      newLogs.push({
        id: `log-${Date.now()}-${offset}`,
        entityType: "purchase_order",
        entityId: poId,
        action: "Purchase Order Placed from Requisition",
        actorRole,
        details: `${poNumber} placed with ${vendor?.name ?? vendorId} for ${req.code} (${poItems.length} items, ₹${subtotal.toFixed(2)})`,
        createdAt: now.toISOString(),
      });
    });

    set((s) => {
      const nextPOs = [...createdPOs, ...s.purchaseOrders];
      const nextReqs = s.purchaseRequests.map((r) => {
        if (r.id !== requestId) return r;
        const updatedItems = r.items.map((li) => {
          const upd = lineUpdates.get(li.id);
          if (!upd) return li;
          const nextOrdered = li.orderedQty + upd.addedQty;
          const target = li.approvedQty ?? li.requestedQty;
          return {
            ...li,
            assignedVendorId: upd.vendorId,
            quotedUnitPrice: upd.unitPrice,
            poId: upd.poId,
            orderedQty: nextOrdered,
            status: nextOrdered >= target ? ("Ordered" as const) : li.status,
          };
        });
        const nextReq: PurchaseRequest = { ...r, items: updatedItems };
        nextReq.status = rollUpRequisitionStatus(nextReq, nextPOs);
        return nextReq;
      });

      return {
        purchaseOrders: nextPOs,
        purchaseRequests: nextReqs,
        auditLogs: [...newLogs, ...s.auditLogs],
      };
    });

    return {
      ok: true,
      ids: createdPOs.map((p) => p.id),
      code: createdPOs.map((p) => p.poNumber).join(", "),
    };
  },

  createDirectPurchaseOrder: (input, actorRole) => {
    const denied = authorizationError(actorRole, "po.create");
    if (denied) return denied;
    if (!input.vendorId) {
      return { ok: false, error: "Please select a vendor." };
    }
    if (!input.items || input.items.length === 0) {
      return { ok: false, error: "Please add at least one product to the Purchase Order." };
    }
    for (const li of input.items) {
      if (!(li.orderedQty > 0) || !(li.unitPrice > 0)) {
        return { ok: false, error: "Every line item must have quantity > 0 and unit price > 0." };
      }
    }

    const now = new Date();
    const poNumber = nextCode(
      "PO_",
      get().purchaseOrders.map((p) => p.poNumber)
    );
    const poId = `po-${Date.now()}`;
    const vendor = get().vendors.find((v) => v.id === input.vendorId);

    const poItems: PurchaseOrderItem[] = input.items.map((li, idx) => ({
      id: `poi-${Date.now()}-${idx}`,
      itemId: li.itemId,
      packId: li.packId,
      orderedQty: li.orderedQty,
      receivedQty: 0,
      unitPrice: round2(li.unitPrice),
      lineTotal: round2(li.orderedQty * li.unitPrice),
      remarks: li.remarks?.trim() || undefined,
    }));

    const subtotal = round2(poItems.reduce((s, pi) => s + pi.lineTotal, 0));

    const newPO: PurchaseOrder = {
      id: poId,
      poNumber,
      sourceType: "direct",
      vendorId: input.vendorId,
      items: poItems,
      subtotal,
      totalAmount: subtotal,
      orderDate: now.toISOString().slice(0, 10),
      expectedDeliveryDate: input.expectedDeliveryDate || now.toISOString().slice(0, 10),
      paymentTerms: input.paymentTerms || vendor?.paymentTerms || "Net 30",
      remarks: input.remarks?.trim() || undefined,
      status: "Placed",
      createdBy: formatRoleLabel(actorRole),
      createdByRole: actorRole,
      createdAt: now.toISOString(),
    };

    set((s) => ({
      purchaseOrders: [newPO, ...s.purchaseOrders],
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          entityType: "purchase_order",
          entityId: poId,
          action: "Direct Purchase Order Placed",
          actorRole,
          details: `${poNumber} (Direct PO) placed with ${vendor?.name ?? input.vendorId} for ${poItems.length} items (₹${subtotal.toFixed(2)})`,
          createdAt: now.toISOString(),
        },
        ...s.auditLogs,
      ],
    }));

    return { ok: true, id: poId, code: poNumber };
  },

  updatePurchaseOrderStatus: (poId, status, actorRole) => {
    const denied = authorizationError(actorRole, "po.place");
    if (denied) return denied;
    const po = get().purchaseOrders.find((p) => p.id === poId);
    if (!po) return { ok: false, error: "Purchase order not found." };
    const now = new Date().toISOString();
    set((s) => ({
      purchaseOrders: s.purchaseOrders.map((p) =>
        p.id === poId ? { ...p, status } : p
      ),
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          entityType: "purchase_order",
          entityId: poId,
          action: `PO Status Updated to ${status}`,
          actorRole,
          details: `${po.poNumber} updated from ${po.status} to ${status}`,
          createdAt: now,
        },
        ...s.auditLogs,
      ],
    }));
    return { ok: true };
  },

  receivePurchaseOrder: (input, actorRole) => {
    const denied = authorizationError(actorRole, "goods.receive");
    if (denied) return denied;
    const po = get().purchaseOrders.find((p) => p.id === input.poId);
    if (!po) return { ok: false, error: "Purchase Order not found." };
    if (po.status === "Cancelled") {
      return {
        ok: false,
        error: `Purchase Order ${po.poNumber} is Cancelled and cannot be received.`,
      };
    }

    const receivedLines = (input.lines ?? []).filter(
      (l) => Number.isFinite(l.receivedQty) && l.receivedQty > 0
    );
    if (receivedLines.length === 0) {
      return { ok: false, error: "Enter a received quantity for at least one product." };
    }

    const itemName = (poItemId: string) => {
      const poLine = po.items.find((i) => i.id === poItemId);
      if (!poLine) return "product";
      return useCatalogueStore.getState().itemsById[poLine.itemId]?.name ?? poLine.itemId;
    };

    for (const line of receivedLines) {
      const poLine = po.items.find((i) => i.id === line.poItemId);
      if (!poLine) {
        return {
          ok: false,
          error: "One of the selected products is no longer on this Purchase Order. Reload the page.",
        };
      }
      if (
        typeof line.expectedPreviouslyReceivedQty === "number" &&
        Math.abs(poLine.receivedQty - line.expectedPreviouslyReceivedQty) > 0.0001
      ) {
        return {
          ok: false,
          error: `A newer receipt was already saved against ${po.poNumber}. Reload the page before receiving again.`,
        };
      }
      if (poLine.receivedQty >= poLine.orderedQty) {
        return {
          ok: false,
          error: `${itemName(poLine.id)} is already fully received on ${po.poNumber}.`,
        };
      }
      const damagedQty = line.damagedQty ?? 0;
      if (!Number.isFinite(damagedQty) || damagedQty < 0) {
        return {
          ok: false,
          error: `Damaged quantity for ${itemName(poLine.id)} cannot be negative.`,
        };
      }
      if (damagedQty > line.receivedQty + 0.0001) {
        return {
          ok: false,
          error: `Damaged quantity for ${itemName(
            poLine.id
          )} cannot exceed the actually received quantity.`,
        };
      }
      if (damagedQty > 0 && !line.damageReason) {
        return {
          ok: false,
          error: `Select a damage reason for ${itemName(poLine.id)}.`,
        };
      }
      if (line.damageReason === "Other" && !line.damageRemarks?.trim()) {
        return {
          ok: false,
          error: `Describe the damage for ${itemName(poLine.id)} in the remarks.`,
        };
      }
      if (
        round2(line.receivedQty - damagedQty) <= 0 &&
        !line.inspectionRemarks?.trim()
      ) {
        return {
          ok: false,
          error: `Add inspection remarks explaining why ${itemName(
            poLine.id
          )} was fully rejected.`,
        };
      }
      if (!Number.isFinite(line.receivedUnitPrice) || line.receivedUnitPrice <= 0) {
        return {
          ok: false,
          error: `Actual unit price for ${itemName(poLine.id)} must be greater than zero.`,
        };
      }
      if (
        poLine.receivedQty + round2(line.receivedQty - damagedQty) >
          poLine.orderedQty + 0.0001 &&
        !line.remarks?.trim()
      ) {
        return {
          ok: false,
          error: `Recording more than the remaining quantity of ${itemName(
            poLine.id
          )} needs a remark explaining the excess delivery.`,
        };
      }
      if (
        line.isSubstituted &&
        (!line.substitutedBrand?.trim() || !line.substitutedPackSize?.trim())
      ) {
        return {
          ok: false,
          error: `Select the substituted brand and pack size for ${itemName(poLine.id)}.`,
        };
      }
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const receivedDate = input.receivedDate || nowIso.slice(0, 10);
    const actorLabel = formatRoleLabel(actorRole);

    // Receipt numbers ignore the per-line "/n" suffix so each receipt gets one code.
    const baseReceiptCode = (code: string) => code.split("/")[0];
    const receiptCode = nextCode(
      "GRN-",
      get().stockIns.map((s) => s.receiptCode ?? baseReceiptCode(s.referenceCode))
    );

    const newEntries: StockInEntry[] = receivedLines.map((line, idx) => {
      const poLine = po.items.find((i) => i.id === line.poItemId)!;
      const factor =
        line.isSubstituted && line.substitutedFactor && line.substitutedFactor > 0
          ? line.substitutedFactor
          : getPackFactor(poLine.itemId, poLine.packId);
      const notes = [line.remarks?.trim(), input.notes?.trim()]
        .filter(Boolean)
        .join(" · ");

      return {
        id: `si-${now.getTime()}-${idx}`,
        referenceCode: `${receiptCode}/${idx + 1}`,
        receiptCode,
        entryType: "po_receipt",
        requestId: po.requestId,
        poId: po.id,
        poItemId: poLine.id,
        itemId: poLine.itemId,
        packId: poLine.packId,
        vendorId: po.vendorId,
        receivedQty: round2(line.receivedQty),
        damagedQty: round2(line.damagedQty ?? 0),
        acceptedQty: round2(line.receivedQty - (line.damagedQty ?? 0)),
        damagedAmount: round2((line.damagedQty ?? 0) * line.receivedUnitPrice),
        acceptedAmount: round2((line.receivedQty - (line.damagedQty ?? 0)) * line.receivedUnitPrice),
        damageReason: (line.damagedQty ?? 0) > 0 ? line.damageReason : undefined,
        damageRemarks:
          (line.damagedQty ?? 0) > 0 ? line.damageRemarks?.trim() || undefined : undefined,
        damagePhotoName:
          (line.damagedQty ?? 0) > 0 ? line.damagePhotoName?.trim() || undefined : undefined,
        inspectionRemarks: line.inspectionRemarks?.trim() || undefined,
        receivedUnitPrice: round2(line.receivedUnitPrice),
        receivedBaseUnitPrice: round2(line.receivedUnitPrice / factor),
        receivedDate,
        isSubstituted: Boolean(line.isSubstituted),
        substitutedBrand: line.isSubstituted ? line.substitutedBrand?.trim() : undefined,
        substitutedPackSize: line.isSubstituted ? line.substitutedPackSize?.trim() : undefined,
        substitutedFactor: line.isSubstituted ? factor : undefined,
        substitutionReason: line.isSubstituted ? line.substitutionReason?.trim() : undefined,
        challanNumber: input.challanNumber?.trim() || undefined,
        notes: notes || undefined,
        verificationStatus: "Verified",
        verifiedBy: actorLabel,
        verifiedAt: nowIso,
        inspectedBy: actorLabel,
        inspectedAt: nowIso,
        createdBy: actorLabel,
        createdAt: nowIso,
      };
    });

    const totalReceivedQty = round2(receivedLines.reduce((sum, l) => sum + l.receivedQty, 0));
    const totalDamagedQty = round2(
      receivedLines.reduce((sum, l) => sum + (l.damagedQty ?? 0), 0)
    );
    const totalAcceptedQty = round2(totalReceivedQty - totalDamagedQty);
    const totalValue = round2(
      newEntries.reduce((sum, e) => sum + (e.acceptedQty ?? 0) * e.receivedUnitPrice, 0)
    );

    // The Store Keeper's inspection is the final acceptance step: release accepted qty to stock now.
    for (const entry of newEntries) {
      const acceptedQty = entry.acceptedQty ?? 0;
      if (acceptedQty <= 0) continue;
      const catalogue = useCatalogueStore.getState();
      const item = catalogue.itemsById[entry.itemId];
      if (!item) continue;
      const factor =
        entry.isSubstituted && entry.substitutedFactor
          ? entry.substitutedFactor
          : getPackFactor(entry.itemId, entry.packId);
      catalogue.updateItem(item.id, {
        stock: item.stock + Math.round(acceptedQty * factor),
      });
      useStockStore.getState().applyStockIn({
        itemId: item.id,
        packId: entry.packId,
        qtyPacks: acceptedQty,
        unitPricePerPack: entry.receivedUnitPrice,
        factor,
        date: entry.receivedDate,
        docNumber: entry.receiptCode ?? entry.referenceCode,
      });
    }

    set((s) => {
      const nextPOs = s.purchaseOrders.map((p) => {
        if (p.id !== po.id) return p;
        const nextItems = p.items.map((li) => {
          const line = receivedLines.find((l) => l.poItemId === li.id);
          if (!line) return li;
          const acceptedQty = round2(line.receivedQty - (line.damagedQty ?? 0));
          return { ...li, receivedQty: round2(li.receivedQty + acceptedQty) };
        });
        const allDelivered = nextItems.every((li) => li.receivedQty >= li.orderedQty);
        const anyDelivered = nextItems.some((li) => li.receivedQty > 0);
        const nextStatus: PurchaseOrderStatus = allDelivered
          ? "Delivered"
          : anyDelivered
          ? "Partially Delivered"
          : p.status;
        return { ...p, items: nextItems, status: nextStatus };
      });

      const nextReqs = s.purchaseRequests.map((r) => {
        if (r.id !== po.requestId) return r;
        const nextStatus = rollUpRequisitionStatus(r, nextPOs);
        return {
          ...r,
          status: nextStatus,
          deliveredAt: nextStatus === "Completed" ? nowIso : r.deliveredAt,
          deliveredBy: nextStatus === "Completed" ? actorLabel : r.deliveredBy,
        };
      });

      return {
        stockIns: [...newEntries, ...s.stockIns],
        purchaseOrders: nextPOs,
        purchaseRequests: nextReqs,
        receiptDrafts: s.receiptDrafts.filter((d) => d.poId !== po.id),
        auditLogs: [
          {
            id: `log-${now.getTime()}`,
            entityType: "stock_in",
            entityId: newEntries[0].id,
            action: "Goods Receipt Accepted & Stock Updated",
            actorRole,
            details: `${receiptCode} accepted for ${po.poNumber} — ${newEntries.length} product(s), ${totalAcceptedQty} of ${totalReceivedQty} packs accepted (${totalDamagedQty} damaged/rejected), ₹${totalValue.toFixed(2)} added to stock`,
            createdAt: nowIso,
          },
          ...s.auditLogs,
        ],
      };
    });

    return {
      ok: true,
      id: newEntries[0].id,
      code: receiptCode,
      ids: newEntries.map((e) => e.id),
    };
  },

  receiveOrderLine: (input, actorRole) =>
    get().receivePurchaseOrder(
      {
        poId: input.poId,
        receivedDate: input.receivedDate,
        challanNumber: input.challanNumber,
        notes: input.notes,
        lines: [
          {
            poItemId: input.poItemId,
            receivedQty: input.receivedQty,
            receivedUnitPrice: input.receivedUnitPrice,
            isSubstituted: input.isSubstituted,
            substitutedBrand: input.substitutedBrand,
            substitutedPackSize: input.substitutedPackSize,
            substitutedFactor: input.substitutedFactor,
            substitutionReason: input.substitutionReason,
          },
        ],
      },
      actorRole
    ),

  saveReceiptDraft: (input, actorRole) => {
    const denied = authorizationError(actorRole, "goods.receive");
    if (denied) return denied;
    const po = get().purchaseOrders.find((p) => p.id === input.poId);
    if (!po) return { ok: false, error: "Purchase Order not found." };

    const now = new Date().toISOString();
    const draft: ReceiptDraft = {
      poId: po.id,
      receivedDate: input.receivedDate,
      challanNumber: input.challanNumber?.trim() || undefined,
      notes: input.notes?.trim() || undefined,
      lines: (input.lines ?? []).map((line) => ({
        ...line,
        remarks: line.remarks?.trim() || undefined,
        damageRemarks: line.damageRemarks?.trim() || undefined,
        inspectionRemarks: line.inspectionRemarks?.trim() || undefined,
      })),
      savedAt: now,
      savedBy: formatRoleLabel(actorRole),
    };

    set((s) => ({
      receiptDrafts: [draft, ...s.receiptDrafts.filter((d) => d.poId !== po.id)],
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          entityType: "stock_in",
          entityId: po.id,
          action: "Receipt Draft Saved",
          actorRole,
          details: `Draft saved for ${po.poNumber} with ${draft.lines.length} product line(s) — no receipt or stock recorded`,
          createdAt: now,
        },
        ...s.auditLogs,
      ],
    }));

    return { ok: true, id: po.id, code: po.poNumber };
  },

  clearReceiptDraft: (poId) => {
    set((s) => ({ receiptDrafts: s.receiptDrafts.filter((d) => d.poId !== poId) }));
  },

  submitQuotation: (requestId, quotedUnitPrice, actorRole) => {
    const denied = authorizationError(actorRole, "pr.submitQuote");
    if (denied) return denied;
    const req = get().purchaseRequests.find((r) => r.id === requestId);
    if (!req) return { ok: false, error: "Purchase request not found." };
    if (req.status !== "Placed") {
      return {
        ok: false,
        error: `Cannot save quotation because request status is "${req.status}". Only "Placed" requests can receive quotations.`,
      };
    }
    if (!Number.isFinite(quotedUnitPrice) || quotedUnitPrice <= 0) {
      return { ok: false, error: "Quoted unit price must be greater than zero." };
    }

    const now = new Date().toISOString();
    const factor = getPackFactor(req.itemId, req.packId);
    const baseUnitPrice = round2(quotedUnitPrice / factor);

    set((s) => {
      const existingPriceIdx = s.vendorPrices.findIndex(
        (vp) =>
          vp.vendorId === req.vendorId &&
          vp.itemId === req.itemId &&
          vp.packId === req.packId
      );
      const nextPrices = s.vendorPrices.slice();
      if (existingPriceIdx >= 0) {
        nextPrices[existingPriceIdx] = {
          ...nextPrices[existingPriceIdx],
          unitPrice: round2(quotedUnitPrice),
          baseUnitPrice,
          lastQuotedAt: now.slice(0, 10),
        };
      } else {
        nextPrices.push({
          id: `vp-${Date.now()}`,
          vendorId: req.vendorId,
          itemId: req.itemId,
          packId: req.packId,
          unitPrice: round2(quotedUnitPrice),
          baseUnitPrice,
          lastQuotedAt: now.slice(0, 10),
        });
      }

      return {
        purchaseRequests: s.purchaseRequests.map((r) =>
          r.id === requestId
            ? {
                ...r,
                status: "Quoted",
                quotedUnitPrice: round2(quotedUnitPrice),
                quotedAt: now,
                quotedBy: formatRoleLabel(actorRole),
              }
            : r
        ),
        vendorPrices: nextPrices,
        auditLogs: [
          {
            id: `log-${Date.now()}`,
            entityType: "request",
            entityId: requestId,
            action: "Quotation Saved",
            actorRole,
            details: `${req.code} quoted at ₹${round2(quotedUnitPrice).toFixed(2)}/pack`,
            createdAt: now,
          },
          ...s.auditLogs,
        ],
      };
    });
    return { ok: true, id: requestId, code: req.code };
  },

  receiveGoods: (input, actorRole) => {
    const denied = authorizationError(actorRole, "goods.receive");
    if (denied) return denied;
    const req = get().purchaseRequests.find((r) => r.id === input.requestId);
    if (!req) return { ok: false, error: "Purchase request not found." };
    if (req.status !== "Quoted") {
      return {
        ok: false,
        error: `Only "Quoted" requests can be received. Current status is "${req.status}".`,
      };
    }
    if (!input.receivedQty || input.receivedQty <= 0) {
      return { ok: false, error: "Received quantity must be greater than zero." };
    }
    if (!input.receivedUnitPrice || input.receivedUnitPrice <= 0) {
      return { ok: false, error: "Received unit price must be greater than zero." };
    }
    if (input.isSubstituted && (!input.substitutedBrand?.trim() || !input.substitutedPackSize?.trim())) {
      return { ok: false, error: "Please provide substituted brand and pack size." };
    }

    const now = new Date().toISOString();
    const factor =
      input.isSubstituted && input.substitutedFactor && input.substitutedFactor > 0
        ? input.substitutedFactor
        : getPackFactor(req.itemId, req.packId);
    const refCode = nextCode(
      "GRN-",
      get().stockIns.map((s) => s.referenceCode)
    );
    const entryId = `si-${Date.now()}`;

    const newEntry: StockInEntry = {
      id: entryId,
      referenceCode: refCode,
      entryType: "po_receipt",
      requestId: req.id,
      itemId: req.itemId,
      packId: req.packId,
      vendorId: req.vendorId,
      quotedQty: req.requestedQty,
      quotedUnitPrice: req.quotedUnitPrice,
      receivedQty: input.receivedQty,
      receivedUnitPrice: round2(input.receivedUnitPrice),
      receivedBaseUnitPrice: round2(input.receivedUnitPrice / factor),
      receivedDate: input.receivedDate || now.slice(0, 10),
      isSubstituted: Boolean(input.isSubstituted),
      substitutedBrand: input.isSubstituted ? input.substitutedBrand?.trim() : undefined,
      substitutedPackSize: input.isSubstituted ? input.substitutedPackSize?.trim() : undefined,
      substitutedFactor: input.isSubstituted ? factor : undefined,
      substitutionReason: input.isSubstituted ? input.substitutionReason?.trim() : undefined,
      challanNumber: input.challanNumber?.trim() || undefined,
      notes: input.notes?.trim() || undefined,
      verificationStatus: "Pending Verification",
      createdBy: formatRoleLabel(actorRole),
      createdAt: now,
    };

    set((s) => ({
      stockIns: [newEntry, ...s.stockIns],
      purchaseRequests: s.purchaseRequests.map((r) =>
        r.id === req.id
          ? {
              ...r,
              status: "Delivered",
              deliveredAt: now,
              deliveredBy: formatRoleLabel(actorRole),
            }
          : r
      ),
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          entityType: "stock_in",
          entityId: entryId,
          action: "Goods Received (Pending Verification)",
          actorRole,
          details: `${refCode} recorded for ${req.code} (${input.receivedQty} packs @ ₹${round2(input.receivedUnitPrice).toFixed(2)})`,
          createdAt: now,
        },
        ...s.auditLogs,
      ],
    }));

    return { ok: true, id: entryId, code: refCode };
  },

  createDirectStockIn: (input, actorRole) => {
    const denied = authorizationError(actorRole, "stockIn.direct");
    if (denied) return denied;
    if (!input.itemId || !input.packId || !input.vendorId) {
      return { ok: false, error: "Please select a product, brand/pack, and vendor." };
    }
    if (!input.receivedQty || input.receivedQty <= 0) {
      return { ok: false, error: "Received quantity must be greater than zero." };
    }
    if (!input.receivedUnitPrice || input.receivedUnitPrice <= 0) {
      return { ok: false, error: "Unit price must be greater than zero." };
    }

    const now = new Date().toISOString();
    const actorLabel = formatRoleLabel(actorRole);
    const factor = getPackFactor(input.itemId, input.packId);
    const refCode = nextCode(
      "DSI-",
      get().stockIns.map((s) => s.referenceCode)
    );
    const entryId = `si-${Date.now()}`;
    const acceptedAmount = round2(input.receivedQty * input.receivedUnitPrice);

    // Direct stock-in is accepted on receipt — there is no separate verification step.
    const catalogue = useCatalogueStore.getState();
    const catalogueItem = catalogue.itemsById[input.itemId];
    if (catalogueItem) {
      catalogue.updateItem(catalogueItem.id, {
        stock: catalogueItem.stock + Math.round(input.receivedQty * factor),
      });
    }
    useStockStore.getState().applyStockIn({
      itemId: input.itemId,
      packId: input.packId,
      qtyPacks: input.receivedQty,
      unitPricePerPack: input.receivedUnitPrice,
      factor,
      date: input.receivedDate || now.slice(0, 10),
      docNumber: refCode,
    });

    const entry: StockInEntry = {
      id: entryId,
      referenceCode: refCode,
      entryType: "direct_stock_in",
      itemId: input.itemId,
      packId: input.packId,
      vendorId: input.vendorId,
      receivedQty: input.receivedQty,
      receivedUnitPrice: round2(input.receivedUnitPrice),
      receivedBaseUnitPrice: round2(input.receivedUnitPrice / factor),
      damagedQty: 0,
      acceptedQty: input.receivedQty,
      damagedAmount: 0,
      acceptedAmount,
      receivedDate: input.receivedDate || now.slice(0, 10),
      challanNumber: input.challanNumber?.trim() || undefined,
      notes: input.notes?.trim()
        ? `Direct Stock-In: ${input.notes.trim()}`
        : "Direct Stock-In",
      verificationStatus: "Verified",
      verifiedBy: actorLabel,
      verifiedAt: now,
      inspectedBy: actorLabel,
      inspectedAt: now,
      createdBy: actorLabel,
      createdAt: now,
    };

    set((s) => ({
      stockIns: [entry, ...s.stockIns],
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          entityType: "stock_in",
          entityId: entryId,
          action: "Direct Stock-In Accepted",
          actorRole,
          details: `${refCode} accepted on receipt (${input.receivedQty} packs @ ₹${round2(input.receivedUnitPrice).toFixed(2)}) — stock released`,
          createdAt: now,
        },
        ...s.auditLogs,
      ],
    }));

    return { ok: true, id: entryId, code: refCode };
  },

  createVendorBillForPurchaseOrder: (input, actorRole) => {
    const denied = authorizationError(actorRole, "bill.create");
    if (denied) return denied;
    const po = get().purchaseOrders.find((p) => p.id === input.poId);
    if (!po) return { ok: false, error: "Purchase Order not found." };
    if (po.status === "Cancelled") {
      return { ok: false, error: `${po.poNumber} is cancelled and cannot be billed.` };
    }
    if (!input.billNumber.trim()) {
      return { ok: false, error: "Vendor invoice number is required." };
    }
    if (!input.billedAmount || input.billedAmount <= 0) {
      return { ok: false, error: "Invoice amount must be greater than zero." };
    }

    const acceptedValue = poAcceptedValue(get().stockIns, po.id);
    if (acceptedValue <= 0) {
      return { ok: false, error: "Accept goods in P4 before registering the vendor bill." };
    }

    const now = new Date().toISOString();
    const billDate = input.billDate || now.slice(0, 10);
    const activeBills = get().bills.filter(
      (b) => b.status !== "Cancelled" && b.status !== "Voided"
    );

    const existingForPo = activeBills.find((b) => b.poId === po.id);
    if (existingForPo) {
      return {
        ok: false,
        error: `Invoice ${existingForPo.billNumber} is already registered against ${po.poNumber}.`,
      };
    }

    const duplicate = activeBills.find(
      (b) =>
        b.vendorId === po.vendorId &&
        (b.billNumber.trim().toLowerCase() === input.billNumber.trim().toLowerCase() ||
          (b.billDate === billDate && Math.abs(b.billedAmount - round2(input.billedAmount)) < 1))
    );
    if (duplicate) {
      return {
        ok: false,
        error: `Invoice ${duplicate.billNumber} already exists for this vendor — possible duplicate bill.`,
      };
    }

    const receipts = poReceiptEntries(get().stockIns, po.id);
    const billId = `bill-${Date.now()}`;
    const newBill: VendorBill = {
      id: billId,
      billNumber: input.billNumber.trim(),
      vendorId: po.vendorId,
      requestId: po.requestId,
      poId: po.id,
      stockInIds: receipts.map((r) => r.id),
      billDate,
      dueDate: input.dueDate || billDate,
      quotedAmount: acceptedValue,
      receivedAmount: acceptedValue,
      billedAmount: round2(input.billedAmount),
      status: "Pending",
      notes: input.notes?.trim() || undefined,
      createdAt: now,
    };

    set((s) => ({
      bills: [newBill, ...s.bills],
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          entityType: "bill",
          entityId: billId,
          action: "Vendor Bill Registered from Purchase Order",
          actorRole,
          details: `${newBill.billNumber} registered against ${po.poNumber} for ₹${newBill.billedAmount.toFixed(2)} (accepted goods ₹${acceptedValue.toFixed(2)})`,
          createdAt: now,
        },
        ...s.auditLogs,
      ],
    }));

    return { ok: true, id: billId, code: newBill.billNumber };
  },

  approveBill: (billId, overrideReason, actorRole) => {
    const denied = authorizationError(actorRole, "bill.approve");
    if (denied) return denied;
    const bill = get().bills.find((b) => b.id === billId);
    if (!bill) return { ok: false, error: "Bill not found." };
    if (bill.status !== "Pending") {
      return { ok: false, error: `Bill is ${bill.status} and cannot be approved.` };
    }
    const variance = computeBillVariance(bill);
    if (!variance.withinTolerance && !overrideReason?.trim()) {
      return {
        ok: false,
        error: "Variance exceeds 2%. An override reason is required to approve this bill.",
      };
    }

    const now = new Date().toISOString();
    set((s) => ({
      bills: s.bills.map((b) =>
        b.id === billId
          ? {
              ...b,
              status: "Approved",
              overrideReason: overrideReason?.trim() || undefined,
              approvedBy: formatRoleLabel(actorRole),
              approvedAt: now,
            }
          : b
      ),
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          entityType: "bill",
          entityId: billId,
          action: variance.withinTolerance ? "Bill Approved" : "Bill Approved (Variance Override)",
          actorRole,
          details: `${bill.billNumber} approved for ₹${bill.billedAmount.toFixed(2)}${overrideReason?.trim() ? ` — Override: ${overrideReason.trim()}` : ""}`,
          createdAt: now,
        },
        ...s.auditLogs,
      ],
    }));

    return { ok: true, id: billId, code: bill.billNumber };
  },

  cancelBill: (billId, cancelReason, actorRole) => {
    const denied = authorizationError(actorRole, "bill.approve");
    if (denied) return denied;
    const bill = get().bills.find((b) => b.id === billId);
    if (!bill) return { ok: false, error: "Bill not found." };
    if (bill.status === "Cancelled" || bill.status === "Voided") {
      return { ok: false, error: `Bill is already ${bill.status}.` };
    }
    const paid = get().payments.some((p) => p.billId === billId);
    if (paid) {
      return { ok: false, error: "Cannot cancel a bill that already has payments recorded." };
    }
    if (!cancelReason.trim()) {
      return { ok: false, error: "Cancellation reason is required." };
    }

    const now = new Date().toISOString();
    set((s) => ({
      bills: s.bills.map((b) =>
        b.id === billId
          ? {
              ...b,
              status: "Cancelled",
              cancelledBy: formatRoleLabel(actorRole),
              cancelledAt: now,
              cancelReason: cancelReason.trim(),
            }
          : b
      ),
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          entityType: "bill",
          entityId: billId,
          action: "Bill Cancelled",
          actorRole,
          details: `${bill.billNumber} cancelled: ${cancelReason.trim()}`,
          createdAt: now,
        },
        ...s.auditLogs,
      ],
    }));

    return { ok: true, id: billId, code: bill.billNumber };
  },

  recordPayment: (input, actorRole) => {
    const denied = authorizationError(actorRole, "payment.record");
    if (denied) return denied;
    const bill = get().bills.find((b) => b.id === input.billId);
    if (!bill) return { ok: false, error: "Bill not found." };
    if (bill.status !== "Approved") {
      return {
        ok: false,
        error: `Only Approved bills can receive payments. This bill is "${bill.status}".`,
      };
    }
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      return { ok: false, error: "Payment amount must be greater than zero." };
    }
    if (!input.reference.trim()) {
      return { ok: false, error: "Payment reference number is required." };
    }

    const fin = computeBillFinancials(bill, get().payments, get().creditNotes);
    if (round2(input.amount) > round2(fin.remainingBalance + 0.001)) {
      return {
        ok: false,
        error: `Payment amount (₹${round2(input.amount).toFixed(2)}) cannot exceed remaining balance (₹${fin.remainingBalance.toFixed(2)}).`,
      };
    }

    const now = new Date().toISOString();
    const payId = `pay-${Date.now()}`;
    const payment: VendorPayment = {
      id: payId,
      billId: bill.id,
      vendorId: bill.vendorId,
      paymentDate: input.paymentDate || now.slice(0, 10),
      amount: round2(input.amount),
      mode: input.mode,
      reference: input.reference.trim(),
      notes: input.notes?.trim() || undefined,
      recordedBy: formatRoleLabel(actorRole),
      createdAt: now,
    };

    set((s) => ({
      payments: [payment, ...s.payments],
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          entityType: "payment",
          entityId: payId,
          action: "Vendor Payment Recorded",
          actorRole,
          details: `₹${payment.amount.toFixed(2)} paid for ${bill.billNumber} via ${payment.mode} (${payment.reference})`,
          createdAt: now,
        },
        ...s.auditLogs,
      ],
    }));

    return { ok: true, id: payId };
  },

  voidDuplicateBill: (pairId, billIdToVoid, voidReason, actorRole) => {
    const denied = authorizationError(actorRole, "duplicate.manage");
    if (denied) return denied;
    const bill = get().bills.find((b) => b.id === billIdToVoid);
    if (!bill) return { ok: false, error: "Bill not found." };
    if (bill.status === "Voided") {
      return { ok: false, error: "Bill is already voided." };
    }
    if (!voidReason.trim()) {
      return { ok: false, error: "A void reason is required for the audit trail." };
    }

    const now = new Date().toISOString();
    const wasApproved = bill.status === "Approved";

    set((s) => ({
      bills: s.bills.map((b) =>
        b.id === billIdToVoid
          ? {
              ...b,
              status: "Voided",
              wasApprovedBeforeVoid: wasApproved,
              voidReason: voidReason.trim(),
              voidedBy: formatRoleLabel(actorRole),
              voidedAt: now,
            }
          : b
      ),
      duplicatePairs: s.duplicatePairs.map((p) =>
        p.id === pairId
          ? {
              ...p,
              status: "voided",
              resolutionNote: `Voided ${bill.billNumber}: ${voidReason.trim()}`,
              resolvedBy: formatRoleLabel(actorRole),
              resolvedAt: now,
            }
          : p
      ),
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          entityType: "bill",
          entityId: billIdToVoid,
          action: "Duplicate Bill Voided (Reversing Entry)",
          actorRole,
          details: `${bill.billNumber} voided (${wasApproved ? "reversing entry created on vendor ledger" : "pre-approval void"}). Reason: ${voidReason.trim()}`,
          createdAt: now,
        },
        ...s.auditLogs,
      ],
    }));

    return { ok: true, id: billIdToVoid, code: bill.billNumber };
  },

  keepDuplicateBill: (pairId, note, actorRole) => {
    const denied = authorizationError(actorRole, "duplicate.manage");
    if (denied) return denied;
    const pair = get().duplicatePairs.find((p) => p.id === pairId);
    if (!pair) return { ok: false, error: "Duplicate pair not found." };
    const now = new Date().toISOString();

    set((s) => ({
      duplicatePairs: s.duplicatePairs.map((p) =>
        p.id === pairId
          ? {
              ...p,
              status: "kept",
              resolutionNote: note.trim() || "Verified as distinct legitimate transaction",
              resolvedBy: formatRoleLabel(actorRole),
              resolvedAt: now,
            }
          : p
      ),
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          entityType: "bill",
          entityId: pair.billIdB,
          action: "Duplicate Alert Dismissed (Kept)",
          actorRole,
          details: `Kept both bills for pair ${pairId}${note.trim() ? `: ${note.trim()}` : ""}`,
          createdAt: now,
        },
        ...s.auditLogs,
      ],
    }));

    return { ok: true, id: pairId };
  },

  createCreditNote: (input, actorRole) => {
    const denied = authorizationError(actorRole, "creditNote.manage");
    if (denied) return denied;
    const bill = get().bills.find((b) => b.id === input.billId);
    if (!bill) return { ok: false, error: "Target bill not found." };
    if (bill.status !== "Approved") {
      return { ok: false, error: "Credit notes can only be issued against Approved bills." };
    }
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      return { ok: false, error: "Credit amount must be greater than zero." };
    }
    if (!input.reason.trim()) {
      return { ok: false, error: "Credit note reason is required." };
    }

    const fin = computeBillFinancials(bill, get().payments, get().creditNotes);
    const maxCreditable = round2(bill.billedAmount - fin.totalCredited);
    if (round2(input.amount) > round2(maxCreditable + 0.001)) {
      return {
        ok: false,
        error: `Credit amount (₹${round2(input.amount).toFixed(2)}) exceeds available creditable bill amount (₹${maxCreditable.toFixed(2)}).`,
      };
    }

    const now = new Date().toISOString();
    const cnNum = nextCode(
      "CN-",
      get().creditNotes.map((c) => c.creditNoteNumber)
    );
    const cnId = `cn-${Date.now()}`;

    const newCN: CreditNote = {
      id: cnId,
      creditNoteNumber: cnNum,
      billId: bill.id,
      vendorId: bill.vendorId,
      date: input.date || now.slice(0, 10),
      reasonType: input.reasonType,
      reason: input.reason.trim(),
      amount: round2(input.amount),
      refundRecorded: input.refundRecorded,
      refundMode: input.refundRecorded ? input.refundMode : undefined,
      refundReference: input.refundRecorded ? input.refundReference?.trim() : undefined,
      createdBy: formatRoleLabel(actorRole),
      createdAt: now,
    };

    set((s) => ({
      creditNotes: [newCN, ...s.creditNotes],
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          entityType: "credit_note",
          entityId: cnId,
          action: "Credit Note Issued",
          actorRole,
          details: `${cnNum} (₹${newCN.amount.toFixed(2)}) issued against ${bill.billNumber} (${input.reasonType})`,
          createdAt: now,
        },
        ...s.auditLogs,
      ],
    }));

    return { ok: true, id: cnId, code: cnNum };
  },

  addVendor: (input, actorRole) => {
    const denied = authorizationError(actorRole, "vendor.manage");
    if (denied) return denied;
    if (!input.name.trim()) return { ok: false, error: "Vendor name is required." };
    const now = new Date().toISOString();
    const code = nextCode(
      "VND-",
      get().vendors.map((v) => v.code)
    );
    const id = `ven-${Date.now()}`;
    const newVendor: Vendor = {
      ...input,
      id,
      code,
      priceTolerancePct:
        Number.isFinite(input.priceTolerancePct) && input.priceTolerancePct >= 0
          ? input.priceTolerancePct
          : 2,
      createdAt: now,
    };

    set((s) => ({
      vendors: [newVendor, ...s.vendors],
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          entityType: "vendor",
          entityId: id,
          action: "Vendor Created",
          actorRole,
          details: `${code} · ${newVendor.name} added`,
          createdAt: now,
        },
        ...s.auditLogs,
      ],
    }));

    return { ok: true, id, code };
  },

  updateVendor: (vendorId, data, actorRole) => {
    const denied = authorizationError(actorRole, "vendor.manage");
    if (denied) return denied;
    const existing = get().vendors.find((v) => v.id === vendorId);
    if (!existing) return { ok: false, error: "Vendor not found." };
    const now = new Date().toISOString();
    set((s) => ({
      vendors: s.vendors.map((v) => (v.id === vendorId ? { ...v, ...data } : v)),
      auditLogs: [
        {
          id: `log-${Date.now()}`,
          entityType: "vendor",
          entityId: vendorId,
          action: "Vendor Updated",
          actorRole,
          details: `${existing.code} · ${data.name || existing.name} updated`,
          createdAt: now,
        },
        ...s.auditLogs,
      ],
    }));
    return { ok: true, id: vendorId, code: existing.code };
  },

  upsertVendorProductPrice: (input, actorRole) => {
    const denied = authorizationError(actorRole, "vendor.manage");
    if (denied) return denied;
    if (!input.vendorId || !input.itemId || !input.packId) {
      return { ok: false, error: "Vendor, product, and pack are required." };
    }
    if (!Number.isFinite(input.unitPrice) || input.unitPrice <= 0) {
      return { ok: false, error: "Price must be greater than zero." };
    }
    const factor = getPackFactor(input.itemId, input.packId);
    const now = new Date().toISOString();
    const baseUnitPrice = round2(input.unitPrice / factor);

    set((s) => {
      const idx = s.vendorPrices.findIndex(
        (vp) =>
          vp.vendorId === input.vendorId &&
          vp.itemId === input.itemId &&
          vp.packId === input.packId
      );
      const next = s.vendorPrices.slice();
      if (idx >= 0) {
        next[idx] = {
          ...next[idx],
          unitPrice: round2(input.unitPrice),
          baseUnitPrice,
          lastQuotedAt: now.slice(0, 10),
          notes: input.notes?.trim() || next[idx].notes,
        };
      } else {
        next.push({
          id: `vp-${Date.now()}`,
          vendorId: input.vendorId,
          itemId: input.itemId,
          packId: input.packId,
          unitPrice: round2(input.unitPrice),
          baseUnitPrice,
          lastQuotedAt: now.slice(0, 10),
          notes: input.notes?.trim() || undefined,
        });
      }
      return {
        vendorPrices: next,
        auditLogs: [
          {
            id: `log-${Date.now()}`,
            entityType: "vendor",
            entityId: input.vendorId,
            action: "Vendor Price Updated",
            actorRole,
            details: `Set price ₹${round2(input.unitPrice).toFixed(2)}/pack (₹${baseUnitPrice.toFixed(2)}/base unit)`,
            createdAt: now,
          },
          ...s.auditLogs,
        ],
      };
    });

    return { ok: true };
  },

  removeVendorProductPrice: (priceId, actorRole) => {
    if (!canPerform(actorRole, "vendor.manage")) return;
    set((s) => ({
      vendorPrices: s.vendorPrices.filter((vp) => vp.id !== priceId),
    }));
  },
}));
