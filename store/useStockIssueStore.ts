"use client";

import { create } from "zustand";
import type {
  LedgerEntry,
  StockItem,
  StockOutlet,
  StockRequest,
  StockRequestItem,
  StockRequestPriority,
  StockRequestStatus,
  StockRequestType,
  StockTransaction,
  StockTransactionLine,
  UserRole,
} from "@/types";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { identityForRole } from "@/lib/stock-issue-utils";

export interface StockActionResult {
  ok: boolean;
  error?: string;
  code?: string;
  id?: string;
}

export interface RaiseRequestInput {
  type: StockRequestType;
  department: string;
  sourceStore: StockOutlet;
  destinationStore?: StockOutlet;
  priority: StockRequestPriority;
  requiredDate: string;
  purpose: string;
  notes?: string;
  items: { itemId: string; requestedQty: number; remarks?: string }[];
}

export interface IssueRequestInput {
  mode: "Issue" | "Transfer";
  destinationStore?: StockOutlet;
  quantities: Record<string, number>;
  remarks?: string;
}

export interface DirectIssueInput {
  sourceStore: StockOutlet;
  department: string;
  purpose: string;
  remarks?: string;
  lines: { itemId: string; qty: number }[];
}

interface StockIssueState {
  requests: StockRequest[];
  transactions: StockTransaction[];
  requestCounter: number;
  issueCounter: number;
  transferCounter: number;
  directCounter: number;

  raiseRequest: (input: RaiseRequestInput, role: UserRole) => StockActionResult;
  startReview: (requestId: string, role: UserRole) => StockActionResult;
  setApprovedQty: (requestId: string, itemId: string, qty: number) => StockActionResult;
  approveRequest: (requestId: string, role: UserRole) => StockActionResult;
  finalizeApproval: (requestId: string, role: UserRole) => StockActionResult;
  rejectItem: (
    requestId: string,
    itemId: string,
    reason: string,
    role: UserRole
  ) => StockActionResult;
  rejectRequest: (requestId: string, reason: string, role: UserRole) => StockActionResult;
  issueRequest: (
    requestId: string,
    input: IssueRequestInput,
    role: UserRole
  ) => StockActionResult;
  directIssue: (input: DirectIssueInput, role: UserRole) => StockActionResult;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function nowIso() {
  return new Date().toISOString();
}

function stamp() {
  return `wf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function nowTime() {
  return new Date().toTimeString().slice(0, 5);
}

function totalOf(item: StockItem) {
  return (
    item.storeStock +
    (item.outletStock["Outlet A"] ?? 0) +
    (item.outletStock["Outlet B"] ?? 0)
  );
}

export function stockAt(item: StockItem | undefined, store: StockOutlet) {
  if (!item) return 0;
  if (store === "Main Store") return item.storeStock;
  return item.outletStock[store] ?? 0;
}

function findStockItem(itemId: string) {
  return useStockStore.getState().stockItems.find((s) => s.itemId === itemId);
}

function unitOf(itemId: string) {
  return useCatalogueStore.getState().itemsById[itemId]?.baseUnit ?? "units";
}

function personFor(role: UserRole) {
  return identityForRole(role);
}

function audit(
  person: { name: string; role: string },
  action: string,
  details?: string
) {
  return {
    id: stamp(),
    at: nowIso(),
    by: person.name,
    role: person.role,
    action,
    details,
  };
}

/**
 * Posts a real stock movement to the stock store and appends the linked
 * ledger entries. Throws a readable error when stock is insufficient.
 */
function postStockMovement(params: {
  docNumber: string;
  sourceStore: StockOutlet;
  destinationStore?: StockOutlet;
  department?: string;
  purpose: string;
  remarks?: string;
  user: string;
  requestCode?: string;
  lines: { itemId: string; qty: number }[];
}) {
  const { stockItems, ledger } = useStockStore.getState();
  const running = new Map<string, number>();

  params.lines.forEach((line) => {
    if (!Number.isFinite(line.qty) || line.qty <= 0) {
      throw new Error("Every quantity must be greater than zero.");
    }
    const si = stockItems.find((x) => x.itemId === line.itemId);
    if (!si) throw new Error("A selected product is no longer stocked.");
    const available = stockAt(si, params.sourceStore);
    if (line.qty > available + 1e-9) {
      throw new Error(
        `Only ${available} ${unitOf(line.itemId)} available in ${params.sourceStore}.`
      );
    }
    if (!running.has(si.itemId)) running.set(si.itemId, totalOf(si));
  });

  const date = today();
  const time = nowTime();
  const entries: LedgerEntry[] = [];
  const isTransfer = Boolean(params.destinationStore);

  const nextItems = stockItems.map((si) => {
    const line = params.lines.find((l) => l.itemId === si.itemId);
    if (!line) return si;

    let storeStock = si.storeStock;
    const outletStock = { ...si.outletStock };

    if (params.sourceStore === "Main Store") {
      storeStock -= line.qty;
    } else {
      outletStock[params.sourceStore] = (outletStock[params.sourceStore] ?? 0) - line.qty;
    }

    if (params.destinationStore) {
      if (params.destinationStore === "Main Store") {
        storeStock += line.qty;
      } else {
        outletStock[params.destinationStore] =
          (outletStock[params.destinationStore] ?? 0) + line.qty;
      }
    }

    return {
      ...si,
      storeStock,
      outletStock,
      lastIssueDate: date,
      lastMovementDate: date,
    };
  });

  params.lines.forEach((line) => {
    const si = stockItems.find((x) => x.itemId === line.itemId);
    if (!si) return;
    const unit = unitOf(line.itemId);
    const before = running.get(line.itemId) ?? totalOf(si);
    const afterOut = before - line.qty;
    running.set(line.itemId, afterOut);

    entries.push({
      id: `led-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      itemId: line.itemId,
      date,
      time,
      docNumber: params.docNumber,
      type: isTransfer ? "Transfer Out" : "Stock Out",
      description: isTransfer
        ? `Transfer ${params.sourceStore} → ${params.destinationStore} (${line.qty} ${unit})`
        : `${params.purpose}${params.department ? ` — ${params.department}` : ""} (${line.qty} ${unit})`,
      qtyIn: 0,
      qtyOut: line.qty,
      unitPrice: si.avgCost,
      runningBalance: afterOut,
      link: "/stock/issue",
      location: params.sourceStore,
      destination: params.destinationStore,
      source: isTransfer
        ? "Stock Transfer OUT"
        : params.purpose === "Wastage"
        ? "Wastage"
        : params.docNumber.startsWith("DSI")
        ? "Direct Stock Issue"
        : "Issue Stock",
      reference: params.requestCode ?? params.department ?? params.docNumber,
      user: params.user,
      approvedBy: "Store Manager",
      remarks: params.remarks,
    });

    if (params.destinationStore) {
      const afterIn = afterOut + line.qty;
      running.set(line.itemId, afterIn);
      entries.push({
        id: `led-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        itemId: line.itemId,
        date,
        time,
        docNumber: params.docNumber,
        type: "Transfer In",
        description: `Received from ${params.sourceStore} — ${params.destinationStore} (${line.qty} ${unit})`,
        qtyIn: line.qty,
        qtyOut: 0,
        unitPrice: si.avgCost,
        runningBalance: afterIn,
        link: "/stock/issue",
        location: params.destinationStore,
        destination: params.destinationStore,
        source: "Stock Transfer IN",
        reference: params.requestCode ?? params.docNumber,
        user: params.user,
        approvedBy: "Store Manager",
        remarks: params.remarks,
      });
    }
  });

  useStockStore.setState({
    stockItems: nextItems,
    ledger: [...ledger, ...entries],
  });
}

function approvedStatusFor(items: StockRequestItem[]): StockRequestStatus {
  const active = items.filter((i) => i.status !== "Rejected");
  if (active.length === 0) return "Rejected";
  if (active.every((i) => i.status === "Approved")) return "Approved";
  return "Partially Approved";
}

// ---------------------------------------------------------------------------
// Seed data
// ---------------------------------------------------------------------------

function seedItem(
  id: string,
  itemId: string,
  requestedQty: number,
  approvedQty: number,
  issuedQty: number,
  status: StockRequestItem["status"],
  rejectionReason?: string
): StockRequestItem {
  return {
    id,
    itemId,
    requestedQty,
    approvedQty,
    issuedQty,
    unit: unitOf(itemId),
    status,
    rejectionReason,
  };
}

const seedRequests: StockRequest[] = [
  {
    id: "sir-2041",
    code: "SIR-2041",
    requestedBy: "Chef Arjun Mehta",
    requesterRole: "Chef",
    department: "Main Kitchen",
    type: "Kitchen Stock Request",
    sourceStore: "Main Store",
    priority: "Urgent",
    status: "Pending",
    requestDate: "2026-12-01T09:20:00.000Z",
    requiredDate: "2026-12-03",
    purpose: "Kitchen Consumption",
    notes: "Banquet dinner for 120 covers on Thursday. Rice and oil are short.",
    items: [
      seedItem("sir-2041-1", "item-1", 30, 0, 0, "Pending"),
      seedItem("sir-2041-2", "item-17", 20, 0, 0, "Pending"),
      seedItem("sir-2041-3", "item-23", 12, 0, 0, "Pending"),
    ],
    auditTrail: [
      {
        id: "aud-2041-1",
        at: "2026-12-01T09:20:00.000Z",
        by: "Chef Arjun Mehta",
        role: "Chef",
        action: "Request submitted",
        details: "3 products for the banquet menu.",
      },
    ],
    createdAt: "2026-12-01T09:20:00.000Z",
  },
  {
    id: "sir-2040",
    code: "SIR-2040",
    requestedBy: "Priya Nair",
    requesterRole: "Department Staff",
    department: "Housekeeping",
    type: "Department Stock Request",
    sourceStore: "Main Store",
    priority: "Normal",
    status: "Pending",
    requestDate: "2026-12-01T08:05:00.000Z",
    requiredDate: "2026-12-04",
    purpose: "Housekeeping Use",
    notes: "Weekly floor-cleaning allocation for floors 2–5.",
    items: [
      seedItem("sir-2040-1", "item-61", 10, 0, 0, "Pending"),
      seedItem("sir-2040-2", "item-62", 6, 0, 0, "Pending"),
    ],
    auditTrail: [
      {
        id: "aud-2040-1",
        at: "2026-12-01T08:05:00.000Z",
        by: "Priya Nair",
        role: "Department Staff",
        action: "Request submitted",
      },
    ],
    createdAt: "2026-12-01T08:05:00.000Z",
  },
  {
    id: "sir-2039",
    code: "SIR-2039",
    requestedBy: "Rakesh Pillai",
    requesterRole: "Store Keeper",
    department: "Bakery",
    type: "Kitchen Stock Request",
    sourceStore: "Main Store",
    priority: "Urgent",
    status: "Under Review",
    requestDate: "2026-11-30T16:40:00.000Z",
    requiredDate: "2026-12-02",
    purpose: "Kitchen Consumption",
    notes: "Bakery production for the weekend pastry counter.",
    items: [
      seedItem("sir-2039-1", "item-4", 15, 0, 0, "Pending"),
      seedItem("sir-2039-2", "item-22", 6, 0, 0, "Pending"),
    ],
    auditTrail: [
      {
        id: "aud-2039-1",
        at: "2026-11-30T16:40:00.000Z",
        by: "Rakesh Pillai",
        role: "Store Keeper",
        action: "Request submitted",
      },
      {
        id: "aud-2039-2",
        at: "2026-12-01T07:55:00.000Z",
        by: "Meera Iyer",
        role: "Store Manager",
        action: "Review started",
      },
    ],
    createdAt: "2026-11-30T16:40:00.000Z",
  },
  {
    id: "sir-2038",
    code: "SIR-2038",
    requestedBy: "Meera Krishnan",
    requesterRole: "Kitchen Staff",
    department: "F&B Service",
    type: "Department Stock Request",
    sourceStore: "Main Store",
    priority: "Normal",
    status: "Approved",
    requestDate: "2026-11-30T11:10:00.000Z",
    requiredDate: "2026-12-02",
    purpose: "Kitchen Consumption",
    notes: "A la carte service — cream sauce base.",
    items: [
      seedItem("sir-2038-1", "item-19", 8, 8, 0, "Approved"),
      seedItem("sir-2038-2", "item-24", 24, 24, 0, "Approved"),
    ],
    reviewedBy: "Meera Iyer",
    reviewedAt: "2026-11-30T13:25:00.000Z",
    auditTrail: [
      {
        id: "aud-2038-1",
        at: "2026-11-30T11:10:00.000Z",
        by: "Meera Krishnan",
        role: "Kitchen Staff",
        action: "Request submitted",
      },
      {
        id: "aud-2038-2",
        at: "2026-11-30T13:25:00.000Z",
        by: "Meera Iyer",
        role: "Store Manager",
        action: "Request approved",
        details: "All quantities available in Main Store.",
      },
    ],
    createdAt: "2026-11-30T11:10:00.000Z",
  },
  {
    id: "sir-2037",
    code: "SIR-2037",
    requestedBy: "Suresh Menon",
    requesterRole: "Store Keeper",
    department: "Outlet A",
    type: "Store-to-Store Transfer Request",
    sourceStore: "Main Store",
    destinationStore: "Outlet A",
    priority: "Normal",
    status: "Approved",
    requestDate: "2026-11-30T09:35:00.000Z",
    requiredDate: "2026-12-02",
    purpose: "Outlet Replenishment",
    notes: "Replenish the Outlet A dry store before the weekend.",
    items: [seedItem("sir-2037-1", "item-2", 20, 20, 0, "Approved")],
    reviewedBy: "Meera Iyer",
    reviewedAt: "2026-11-30T10:05:00.000Z",
    auditTrail: [
      {
        id: "aud-2037-1",
        at: "2026-11-30T09:35:00.000Z",
        by: "Suresh Menon",
        role: "Store Keeper",
        action: "Transfer request submitted",
      },
      {
        id: "aud-2037-2",
        at: "2026-11-30T10:05:00.000Z",
        by: "Meera Iyer",
        role: "Store Manager",
        action: "Request approved",
      },
    ],
    createdAt: "2026-11-30T09:35:00.000Z",
  },
  {
    id: "sir-2036",
    code: "SIR-2036",
    requestedBy: "Chef Arjun Mehta",
    requesterRole: "Chef",
    department: "Main Kitchen",
    type: "Kitchen Stock Request",
    sourceStore: "Main Store",
    priority: "Normal",
    status: "Partially Issued",
    requestDate: "2026-11-29T10:15:00.000Z",
    requiredDate: "2026-11-30",
    purpose: "Kitchen Consumption",
    notes: "Pepper mill restock for the grill section.",
    items: [seedItem("sir-2036-1", "item-10", 12, 10, 6, "Partially Approved")],
    reviewedBy: "Meera Iyer",
    reviewedAt: "2026-11-29T11:00:00.000Z",
    issueNumber: "ISS-1003",
    auditTrail: [
      {
        id: "aud-2036-1",
        at: "2026-11-29T10:15:00.000Z",
        by: "Chef Arjun Mehta",
        role: "Chef",
        action: "Request submitted",
      },
      {
        id: "aud-2036-2",
        at: "2026-11-29T11:00:00.000Z",
        by: "Meera Iyer",
        role: "Store Manager",
        action: "Partially approved",
        details: "Approved 10 kg against a request of 12 kg.",
      },
      {
        id: "aud-2036-3",
        at: "2026-11-30T08:40:00.000Z",
        by: "Rakesh Pillai",
        role: "Store Keeper",
        action: "Stock issued",
        details: "ISS-1003 · 6 kg issued, balance 4 kg pending.",
      },
    ],
    createdAt: "2026-11-29T10:15:00.000Z",
  },
  {
    id: "sir-2035",
    code: "SIR-2035",
    requestedBy: "Vikram Rao",
    requesterRole: "Department Staff",
    department: "Maintenance",
    type: "Department Stock Request",
    sourceStore: "Main Store",
    priority: "Low",
    status: "Issued",
    requestDate: "2026-11-28T14:30:00.000Z",
    requiredDate: "2026-11-29",
    purpose: "Maintenance",
    notes: "Sanitising the service lift lobby.",
    items: [seedItem("sir-2035-1", "item-62", 4, 4, 4, "Issued")],
    reviewedBy: "Meera Iyer",
    reviewedAt: "2026-11-28T15:10:00.000Z",
    issueNumber: "ISS-1002",
    auditTrail: [
      {
        id: "aud-2035-1",
        at: "2026-11-28T14:30:00.000Z",
        by: "Vikram Rao",
        role: "Department Staff",
        action: "Request submitted",
      },
      {
        id: "aud-2035-2",
        at: "2026-11-28T15:10:00.000Z",
        by: "Meera Iyer",
        role: "Store Manager",
        action: "Request approved",
      },
      {
        id: "aud-2035-3",
        at: "2026-11-29T09:15:00.000Z",
        by: "Rakesh Pillai",
        role: "Store Keeper",
        action: "Stock issued",
        details: "ISS-1002 · 4 L issued to Maintenance.",
      },
    ],
    createdAt: "2026-11-28T14:30:00.000Z",
  },
  {
    id: "sir-2034",
    code: "SIR-2034",
    requestedBy: "Chef Arjun Mehta",
    requesterRole: "Chef",
    department: "Bakery",
    type: "Kitchen Stock Request",
    sourceStore: "Main Store",
    priority: "Urgent",
    status: "Rejected",
    requestDate: "2026-11-27T16:05:00.000Z",
    requiredDate: "2026-11-28",
    purpose: "Kitchen Consumption",
    notes: "Extra eggs for the Sunday brunch buffet.",
    items: [
      seedItem(
        "sir-2034-1",
        "item-24",
        60,
        0,
        0,
        "Rejected",
        "Weekly egg allocation was already issued on 26 Nov."
      ),
    ],
    rejectionReason:
      "Weekly egg allocation was already issued on 26 Nov. Resubmit after the next delivery.",
    reviewedBy: "Meera Iyer",
    reviewedAt: "2026-11-27T17:20:00.000Z",
    auditTrail: [
      {
        id: "aud-2034-1",
        at: "2026-11-27T16:05:00.000Z",
        by: "Chef Arjun Mehta",
        role: "Chef",
        action: "Request submitted",
      },
      {
        id: "aud-2034-2",
        at: "2026-11-27T17:20:00.000Z",
        by: "Meera Iyer",
        role: "Store Manager",
        action: "Request rejected",
        details:
          "Weekly egg allocation was already issued on 26 Nov. Resubmit after the next delivery.",
      },
    ],
    createdAt: "2026-11-27T16:05:00.000Z",
  },
  {
    id: "sir-2033",
    code: "SIR-2033",
    requestedBy: "Suresh Menon",
    requesterRole: "Store Keeper",
    department: "Outlet B",
    type: "Store-to-Store Transfer Request",
    sourceStore: "Main Store",
    destinationStore: "Outlet B",
    priority: "Normal",
    status: "Transferred",
    requestDate: "2026-11-26T11:20:00.000Z",
    requiredDate: "2026-11-27",
    purpose: "Outlet Replenishment",
    notes: "Flour stock for the Outlet B bakery counter.",
    items: [seedItem("sir-2033-1", "item-5", 25, 25, 25, "Issued")],
    reviewedBy: "Meera Iyer",
    reviewedAt: "2026-11-26T12:00:00.000Z",
    transferNumber: "TRF-2001",
    auditTrail: [
      {
        id: "aud-2033-1",
        at: "2026-11-26T11:20:00.000Z",
        by: "Suresh Menon",
        role: "Store Keeper",
        action: "Transfer request submitted",
      },
      {
        id: "aud-2033-2",
        at: "2026-11-26T12:00:00.000Z",
        by: "Meera Iyer",
        role: "Store Manager",
        action: "Request approved",
      },
      {
        id: "aud-2033-3",
        at: "2026-11-27T08:30:00.000Z",
        by: "Rakesh Pillai",
        role: "Store Keeper",
        action: "Stock transferred",
        details: "TRF-2001 · Main Store → Outlet B, 25 kg.",
      },
    ],
    createdAt: "2026-11-26T11:20:00.000Z",
  },
  {
    id: "sir-2032",
    code: "SIR-2032",
    requestedBy: "Anita Sharma",
    requesterRole: "Department Staff",
    department: "Housekeeping",
    type: "Department Stock Request",
    sourceStore: "Main Store",
    priority: "Normal",
    status: "Partially Approved",
    requestDate: "2026-11-25T09:45:00.000Z",
    requiredDate: "2026-11-27",
    purpose: "Housekeeping Use",
    notes: "Deep-clean before the corporate event.",
    items: [seedItem("sir-2032-1", "item-61", 20, 12, 0, "Partially Approved")],
    reviewedBy: "Meera Iyer",
    reviewedAt: "2026-11-25T11:15:00.000Z",
    auditTrail: [
      {
        id: "aud-2032-1",
        at: "2026-11-25T09:45:00.000Z",
        by: "Anita Sharma",
        role: "Department Staff",
        action: "Request submitted",
      },
      {
        id: "aud-2032-2",
        at: "2026-11-25T11:15:00.000Z",
        by: "Meera Iyer",
        role: "Store Manager",
        action: "Partially approved",
        details: "Approved 12 L against a request of 20 L to protect the safety buffer.",
      },
    ],
    createdAt: "2026-11-25T09:45:00.000Z",
  },
];

const seedTransactions: StockTransaction[] = [
  {
    id: "stx-1004",
    code: "ISS-1004",
    type: "Issue",
    fromStore: "Main Store",
    toStoreOrDepartment: "Main Kitchen",
    department: "Main Kitchen",
    purpose: "Kitchen Consumption",
    lines: [
      { itemId: "item-1", qty: 6, unit: "kg", fromStore: "Main Store" },
      { itemId: "item-17", qty: 3, unit: "L", fromStore: "Main Store" },
    ],
    createdBy: "Rakesh Pillai",
    createdByRole: "Store Keeper",
    createdAt: "2026-11-30T07:45:00.000Z",
    status: "Completed",
    remarks: "Morning kitchen issue.",
  },
  {
    id: "stx-2002",
    code: "TRF-2002",
    type: "Transfer",
    fromStore: "Main Store",
    toStoreOrDepartment: "Outlet A",
    purpose: "Outlet Replenishment",
    lines: [
      {
        itemId: "item-2",
        qty: 10,
        unit: "kg",
        fromStore: "Main Store",
        toStore: "Outlet A",
      },
    ],
    createdBy: "Rakesh Pillai",
    createdByRole: "Store Keeper",
    createdAt: "2026-11-29T15:20:00.000Z",
    status: "Completed",
  },
  {
    id: "stx-1003",
    code: "ISS-1003",
    type: "Issue",
    fromStore: "Main Store",
    toStoreOrDepartment: "Main Kitchen",
    department: "Main Kitchen",
    purpose: "Kitchen Consumption",
    lines: [{ itemId: "item-10", qty: 6, unit: "kg", fromStore: "Main Store" }],
    requestId: "sir-2036",
    requestCode: "SIR-2036",
    createdBy: "Rakesh Pillai",
    createdByRole: "Store Keeper",
    createdAt: "2026-11-30T08:40:00.000Z",
    status: "Completed",
    remarks: "Partial issue against SIR-2036.",
  },
  {
    id: "stx-1002",
    code: "ISS-1002",
    type: "Issue",
    fromStore: "Main Store",
    toStoreOrDepartment: "Maintenance",
    department: "Maintenance",
    purpose: "Maintenance",
    lines: [{ itemId: "item-62", qty: 4, unit: "L", fromStore: "Main Store" }],
    requestId: "sir-2035",
    requestCode: "SIR-2035",
    createdBy: "Rakesh Pillai",
    createdByRole: "Store Keeper",
    createdAt: "2026-11-29T09:15:00.000Z",
    status: "Completed",
  },
  {
    id: "stx-2001",
    code: "TRF-2001",
    type: "Transfer",
    fromStore: "Main Store",
    toStoreOrDepartment: "Outlet B",
    purpose: "Outlet Replenishment",
    lines: [
      {
        itemId: "item-5",
        qty: 25,
        unit: "kg",
        fromStore: "Main Store",
        toStore: "Outlet B",
      },
    ],
    requestId: "sir-2033",
    requestCode: "SIR-2033",
    createdBy: "Rakesh Pillai",
    createdByRole: "Store Keeper",
    createdAt: "2026-11-27T08:30:00.000Z",
    status: "Completed",
    remarks: "Internal transfer — no consumption.",
  },
  {
    id: "stx-4002",
    code: "DSI-4002",
    type: "Direct Issue",
    fromStore: "Main Store",
    toStoreOrDepartment: "Main Kitchen",
    department: "Main Kitchen",
    purpose: "Kitchen Consumption",
    lines: [{ itemId: "item-22", qty: 4, unit: "kg", fromStore: "Main Store" }],
    createdBy: "Rakesh Pillai",
    createdByRole: "Store Keeper",
    createdAt: "2026-11-28T10:05:00.000Z",
    status: "Completed",
    remarks: "Urgent butter request for the dessert section.",
  },
  {
    id: "stx-4001",
    code: "DSI-4001",
    type: "Direct Issue",
    fromStore: "Main Store",
    toStoreOrDepartment: "Housekeeping",
    department: "Housekeeping",
    purpose: "Housekeeping Use",
    lines: [{ itemId: "item-61", qty: 6, unit: "L", fromStore: "Main Store" }],
    createdBy: "Rakesh Pillai",
    createdByRole: "Store Keeper",
    createdAt: "2026-11-27T17:35:00.000Z",
    status: "Completed",
  },
];

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export const useStockIssueStore = create<StockIssueState>((set, get) => ({
  requests: seedRequests,
  transactions: seedTransactions,
  requestCounter: 2042,
  issueCounter: 1005,
  transferCounter: 2003,
  directCounter: 4003,

  raiseRequest: (input, role) => {
    if (input.items.length === 0) {
      return { ok: false, error: "Add at least one product to the request." };
    }
    const invalid = input.items.find(
      (line) => !Number.isFinite(line.requestedQty) || line.requestedQty <= 0
    );
    if (invalid) {
      return { ok: false, error: "Every requested quantity must be greater than zero." };
    }
    if (
      input.type === "Store-to-Store Transfer Request" &&
      (!input.destinationStore || input.destinationStore === input.sourceStore)
    ) {
      return { ok: false, error: "Choose a destination store different from the source store." };
    }

    const person = personFor(role);
    const code = `SIR-${get().requestCounter}`;
    const createdAt = nowIso();
    const request: StockRequest = {
      id: `sir-${Date.now()}`,
      code,
      requestedBy: person.name,
      requesterRole: person.role,
      department: input.department,
      type: input.type,
      sourceStore: input.sourceStore,
      destinationStore:
        input.type === "Store-to-Store Transfer Request"
          ? input.destinationStore
          : undefined,
      priority: input.priority,
      status: "Pending",
      requestDate: createdAt,
      requiredDate: input.requiredDate,
      purpose: input.purpose as StockRequest["purpose"],
      notes: input.notes?.trim() || undefined,
      items: input.items.map((line, index) => ({
        id: `sri-${Date.now()}-${index}`,
        itemId: line.itemId,
        requestedQty: line.requestedQty,
        approvedQty: 0,
        issuedQty: 0,
        unit: unitOf(line.itemId),
        status: "Pending" as const,
        remarks: line.remarks?.trim() || undefined,
      })),
      auditTrail: [audit(person, "Request submitted")],
      createdAt,
    };

    set((s) => ({
      requests: [request, ...s.requests],
      requestCounter: s.requestCounter + 1,
    }));
    return { ok: true, code, id: request.id };
  },

  startReview: (requestId, role) => {
    const request = get().requests.find((r) => r.id === requestId);
    if (!request) return { ok: false, error: "Request not found." };
    if (request.status !== "Pending") return { ok: true };
    const person = personFor(role);
    set((s) => ({
      requests: s.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: "Under Review",
              auditTrail: [...r.auditTrail, audit(person, "Review started")],
            }
          : r
      ),
    }));
    return { ok: true };
  },

  setApprovedQty: (requestId, itemId, qty) => {
    const request = get().requests.find((r) => r.id === requestId);
    if (!request) return { ok: false, error: "Request not found." };
    if (request.status !== "Pending" && request.status !== "Under Review") {
      return { ok: false, error: "This request has already been reviewed." };
    }
    const line = request.items.find((i) => i.itemId === itemId);
    if (!line) return { ok: false, error: "Product is not part of this request." };

    const available = stockAt(findStockItem(itemId), request.sourceStore);
    if (!Number.isFinite(qty) || qty < 0) {
      return { ok: false, error: "Enter a valid approved quantity." };
    }
    if (qty > line.requestedQty) {
      return {
        ok: false,
        error: `Approved quantity cannot exceed the requested ${line.requestedQty} ${line.unit}.`,
      };
    }
    if (qty > available + 1e-9) {
      return {
        ok: false,
        error: `Only ${available} ${line.unit} available in ${request.sourceStore}.`,
      };
    }

    const status: StockRequestItem["status"] =
      qty <= 0
        ? "Pending"
        : qty >= line.requestedQty
        ? "Approved"
        : "Partially Approved";

    set((s) => ({
      requests: s.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              items: r.items.map((i) =>
                i.itemId === itemId
                  ? {
                      ...i,
                      approvedQty: qty,
                      status,
                      rejectionReason:
                        status === "Pending" ? undefined : i.rejectionReason,
                    }
                  : i
              ),
            }
          : r
      ),
    }));
    return { ok: true };
  },

  approveRequest: (requestId, role) => {
    const request = get().requests.find((r) => r.id === requestId);
    if (!request) return { ok: false, error: "Request not found." };
    if (request.status !== "Pending" && request.status !== "Under Review") {
      return { ok: false, error: "This request has already been reviewed." };
    }

    const items = request.items.map((line) => {
      if (line.status === "Rejected") return line;
      const available = stockAt(findStockItem(line.itemId), request.sourceStore);
      const qty = Math.min(line.requestedQty, Math.max(0, available));
      const status: StockRequestItem["status"] =
        qty <= 0
          ? "Pending"
          : qty >= line.requestedQty
          ? "Approved"
          : "Partially Approved";
      return { ...line, approvedQty: qty, status };
    });

    const pending = items.filter((i) => i.status === "Pending");
    if (pending.length > 0) {
      set((s) => ({
        requests: s.requests.map((r) => (r.id === requestId ? { ...r, items } : r)),
      }));
      return {
        ok: false,
        error:
          "Some products have no available stock. Reject those items (with a reason) to complete the approval.",
      };
    }

    if (items.filter((i) => i.status !== "Rejected").length === 0) {
      return { ok: false, error: "At least one product must be approved." };
    }

    const person = personFor(role);
    const status = approvedStatusFor(items);
    const approvedCount = items.filter((i) => i.status !== "Rejected").length;
    set((s) => ({
      requests: s.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              items,
              status,
              reviewedBy: person.name,
              reviewedAt: nowIso(),
              auditTrail: [
                ...r.auditTrail,
                audit(
                  person,
                  status === "Approved" ? "Request approved" : "Partially approved",
                  `${approvedCount} of ${items.length} product(s) approved.`
                ),
              ],
            }
          : r
      ),
    }));
    return { ok: true };
  },

  finalizeApproval: (requestId, role) => {
    const request = get().requests.find((r) => r.id === requestId);
    if (!request) return { ok: false, error: "Request not found." };
    if (request.status !== "Pending" && request.status !== "Under Review") {
      return { ok: false, error: "This request has already been reviewed." };
    }
    if (request.items.some((i) => i.status === "Pending")) {
      return {
        ok: false,
        error: "Approve or reject every product before confirming the review.",
      };
    }
    const active = request.items.filter((i) => i.status !== "Rejected");
    if (active.length === 0) {
      return { ok: false, error: "At least one product must be approved." };
    }
    const person = personFor(role);
    const status = approvedStatusFor(request.items);
    set((s) => ({
      requests: s.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status,
              reviewedBy: person.name,
              reviewedAt: nowIso(),
              auditTrail: [
                ...r.auditTrail,
                audit(
                  person,
                  status === "Approved" ? "Request approved" : "Partially approved",
                  `${active.length} of ${r.items.length} product(s) approved.`
                ),
              ],
            }
          : r
      ),
    }));
    return { ok: true };
  },

  rejectItem: (requestId, itemId, reason, role) => {
    const trimmed = reason.trim();
    if (!trimmed) return { ok: false, error: "A rejection reason is required." };
    const request = get().requests.find((r) => r.id === requestId);
    if (!request) return { ok: false, error: "Request not found." };
    if (request.status !== "Pending" && request.status !== "Under Review") {
      return { ok: false, error: "This request has already been reviewed." };
    }
    const line = request.items.find((i) => i.itemId === itemId);
    if (!line) return { ok: false, error: "Product is not part of this request." };

    const person = personFor(role);
    set((s) => ({
      requests: s.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              items: r.items.map((i) =>
                i.itemId === itemId
                  ? {
                      ...i,
                      approvedQty: 0,
                      status: "Rejected" as const,
                      rejectionReason: trimmed,
                    }
                  : i
              ),
              auditTrail: [
                ...r.auditTrail,
                audit(person, "Product rejected", trimmed),
              ],
            }
          : r
      ),
    }));
    return { ok: true };
  },

  rejectRequest: (requestId, reason, role) => {
    const trimmed = reason.trim();
    if (!trimmed) return { ok: false, error: "A rejection reason is required." };
    const request = get().requests.find((r) => r.id === requestId);
    if (!request) return { ok: false, error: "Request not found." };
    if (
      request.status !== "Pending" &&
      request.status !== "Under Review" &&
      request.status !== "Partially Approved" &&
      request.status !== "Approved"
    ) {
      return { ok: false, error: "This request can no longer be rejected." };
    }
    const person = personFor(role);
    set((s) => ({
      requests: s.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: "Rejected",
              rejectionReason: trimmed,
              reviewedBy: person.name,
              reviewedAt: nowIso(),
              items: r.items.map((i) =>
                i.status === "Rejected"
                  ? i
                  : {
                      ...i,
                      approvedQty: 0,
                      status: "Rejected" as const,
                      rejectionReason: trimmed,
                    }
              ),
              auditTrail: [
                ...r.auditTrail,
                audit(person, "Request rejected", trimmed),
              ],
            }
          : r
      ),
    }));
    return { ok: true };
  },

  issueRequest: (requestId, input, role) => {
    const request = get().requests.find((r) => r.id === requestId);
    if (!request) return { ok: false, error: "Request not found." };
    if (
      request.status !== "Approved" &&
      request.status !== "Partially Approved" &&
      request.status !== "Partially Issued"
    ) {
      return { ok: false, error: "Approve the request before issuing stock." };
    }

    const transfer = input.mode === "Transfer";
    if (transfer) {
      if (!input.destinationStore) {
        return { ok: false, error: "Choose a destination store for the transfer." };
      }
      if (input.destinationStore === request.sourceStore) {
        return { ok: false, error: "Source and destination stores must be different." };
      }
    }

    const lines = request.items
      .filter((i) => i.status !== "Rejected")
      .map((i) => ({
        itemId: i.itemId,
        qty: input.quantities[i.itemId] ?? 0,
        unit: i.unit,
      }))
      .filter((l) => l.qty > 0);

    if (lines.length === 0) {
      return { ok: false, error: "Enter an issue quantity for at least one product." };
    }

    for (const line of lines) {
      const item = request.items.find((i) => i.itemId === line.itemId);
      if (!item) continue;
      const remaining = Math.max(0, item.approvedQty - item.issuedQty);
      if (line.qty > remaining + 1e-9) {
        return {
          ok: false,
          error: `Issue quantity for ${item.unit} exceeds the approved balance of ${remaining}.`,
        };
      }
    }

    const person = personFor(role);
    const code = transfer
      ? `TRF-${get().transferCounter}`
      : `ISS-${get().issueCounter}`;

    try {
      postStockMovement({
        docNumber: code,
        sourceStore: request.sourceStore,
        destinationStore: transfer ? input.destinationStore : undefined,
        department: request.department,
        purpose:
          transfer || request.type === "Store-to-Store Transfer Request"
            ? "Internal Transfer"
            : request.purpose,
        remarks: input.remarks?.trim() || request.notes,
        user: person.name,
        requestCode: request.code,
        lines,
      });
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Stock movement failed.",
      };
    }

    const items = request.items.map((item) => {
      const line = lines.find((l) => l.itemId === item.itemId);
      if (!line) return item;
      const issuedQty = item.issuedQty + line.qty;
      const status: StockRequestItem["status"] =
        issuedQty >= item.approvedQty - 1e-9 && item.approvedQty > 0
          ? "Issued"
          : item.status;
      return { ...item, issuedQty, status };
    });

    const approvedQty = items
      .filter((i) => i.status !== "Rejected")
      .reduce((sum, i) => sum + i.approvedQty, 0);
    const issuedQty = items.reduce((sum, i) => sum + i.issuedQty, 0);
    const fullyIssued = approvedQty > 0 && issuedQty >= approvedQty - 1e-9;
    const status: StockRequestStatus = fullyIssued
      ? transfer
        ? "Transferred"
        : "Issued"
      : "Partially Issued";

    const transaction: StockTransaction = {
      id: `stx-${Date.now()}`,
      code,
      type: transfer ? "Transfer" : "Issue",
      fromStore: request.sourceStore,
      toStoreOrDepartment: transfer
        ? input.destinationStore ?? request.destinationStore ?? "Outlet A"
        : request.department,
      department: request.department,
      purpose: transfer ? "Internal Transfer" : request.purpose,
      lines: lines.map((l) => ({
        ...l,
        fromStore: request.sourceStore,
        toStore: transfer ? input.destinationStore : undefined,
      })),
      requestId: request.id,
      requestCode: request.code,
      createdBy: person.name,
      createdByRole: person.role,
      createdAt: nowIso(),
      status: "Completed",
      remarks: input.remarks?.trim() || undefined,
    };

    set((s) => ({
      requests: s.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              items,
              status,
              issueNumber: transfer ? r.issueNumber : code,
              transferNumber: transfer ? code : r.transferNumber,
              auditTrail: [
                ...r.auditTrail,
                audit(
                  person,
                  transfer ? "Stock transferred" : "Stock issued",
                  `${code} · ${transfer ? `${request.sourceStore} → ${transaction.toStoreOrDepartment}` : `to ${request.department}`}.`
                ),
              ],
            }
          : r
      ),
      transactions: [transaction, ...s.transactions],
      issueCounter: transfer ? s.issueCounter : s.issueCounter + 1,
      transferCounter: transfer ? s.transferCounter + 1 : s.transferCounter,
    }));

    return { ok: true, code, id: transaction.id };
  },

  directIssue: (input, role) => {
    const lines = input.lines.filter((l) => l.qty > 0);
    if (lines.length === 0) {
      return { ok: false, error: " Add at least one product with a quantity greater than zero." };
    }
    const person = personFor(role);
    const code = `DSI-${get().directCounter}`;

    try {
      postStockMovement({
        docNumber: code,
        sourceStore: input.sourceStore,
        department: input.department,
        purpose: input.purpose,
        remarks: input.remarks,
        user: person.name,
        lines,
      });
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Stock movement failed.",
      };
    }

    const transaction: StockTransaction = {
      id: `stx-${Date.now()}`,
      code,
      type: "Direct Issue",
      fromStore: input.sourceStore,
      toStoreOrDepartment: input.department,
      department: input.department,
      purpose: input.purpose,
      lines: lines.map((l) => ({
        itemId: l.itemId,
        qty: l.qty,
        unit: unitOf(l.itemId),
        fromStore: input.sourceStore,
      })),
      createdBy: person.name,
      createdByRole: person.role,
      createdAt: nowIso(),
      status: "Completed",
      remarks: input.remarks,
    };

    set((s) => ({
      transactions: [transaction, ...s.transactions],
      directCounter: s.directCounter + 1,
    }));
    return { ok: true, code, id: transaction.id };
  },
}));

export type { StockTransactionLine };
