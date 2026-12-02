"use client";

import { create } from "zustand";
import type {
  StockItem,
  LedgerEntry,
  StockIssue,
  StockAdjustment,
  PhysicalCount,
  PhysicalCountLine,
  ReusableItem,
  IssuePurpose,
  AdjustmentReason,
} from "@/types";
import {
  stockItems as initialStockItems,
  seedLedger,
  reusableItems as initialReusable,
} from "@/lib/stock-mock-data";
import { items as catalogueItems } from "@/lib/mock-data";
import { ROLE_LABELS } from "@/lib/permissions";
import { useCatalogueStore } from "@/store/useCatalogueStore";

interface StockState {
  stockItems: StockItem[];
  ledger: LedgerEntry[];
  issues: StockIssue[];
  adjustments: StockAdjustment[];
  physicalCounts: PhysicalCount[];
  reusableItems: ReusableItem[];
  issueCounter: number;
  adjustmentCounter: number;

  // selectors helpers
  getStockItem: (itemId: string) => StockItem | undefined;
  getLedger: (itemId: string) => LedgerEntry[];

  // mutations
  applyStockIn: (params: {
    itemId: string;
    packId: string;
    qtyPacks: number;
    unitPricePerPack: number;
    factor: number;
    date: string;
    docNumber: string;
    reference?: string;
    source?: string;
    remarks?: string;
    entryType?: "Stock In";
  }) => void;
  issueStock: (issue: Omit<StockIssue, "id" | "issueNumber" | "createdAt">) => StockIssue;
  adjustStock: (adj: Omit<StockAdjustment, "id" | "createdAt">) => StockAdjustment;
  submitPhysicalCount: (lines: PhysicalCountLine[], cutOffDate: string) => PhysicalCount;
  recordReusable: (params: {
    itemId: string;
    action: "Breakage" | "Loss" | "Count";
    qty: number;
    reason?: string;
  }) => void;
  resolveNegative: (itemId: string, qty: number, reason: string) => void;
  updateStockItem: (itemId: string, patch: Partial<StockItem>) => void;
}

function nowIso() {
  return new Date().toISOString();
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function nowTime() {
  return new Date().toTimeString().slice(0, 5);
}

/** Total stock across the store and both outlets (base units). */
function totalOf(si: StockItem) {
  return (
    si.storeStock +
    (si.outletStock["Outlet A"] ?? 0) +
    (si.outletStock["Outlet B"] ?? 0)
  );
}

export const useStockStore = create<StockState>((set, get) => ({
  stockItems: initialStockItems.map((s) => ({ ...s, outletStock: { ...s.outletStock } })),
  ledger: [...seedLedger],
  issues: [],
  adjustments: [],
  physicalCounts: [],
  reusableItems: initialReusable.map((r) => ({ ...r, auditHistory: [...r.auditHistory] })),
  issueCounter: 100,
  adjustmentCounter: 100,

  getStockItem: (itemId) => get().stockItems.find((s) => s.itemId === itemId),

  getLedger: (itemId) =>
    get()
      .ledger.filter((l) => l.itemId === itemId)
      .sort((a, b) => (`${a.date}T${a.time ?? "00:00"}` < `${b.date}T${b.time ?? "00:00"}` ? -1 : 1)),

  applyStockIn: ({
    itemId,
    packId,
    qtyPacks,
    unitPricePerPack,
    factor,
    date,
    docNumber,
    reference,
    source,
    remarks,
  }) => {
    const qtyBase = qtyPacks * factor;
    const user = ROLE_LABELS[currentRole()];
    set((s) => {
      const current = s.stockItems.find((x) => x.itemId === itemId);
      const prevTotal = current ? totalOf(current) : 0;
      const items = s.stockItems.map((si) => {
        if (si.itemId !== itemId) return si;
        const newStock = si.storeStock + qtyBase;
        // running avg cost
        const newAvg =
          si.storeStock + qtyBase > 0
            ? (si.storeStock * si.avgCost + qtyBase * (unitPricePerPack / factor)) /
              (si.storeStock + qtyBase)
            : si.avgCost;
        return { ...si, storeStock: newStock, avgCost: newAvg, lastPurchaseDate: date, lastMovementDate: date };
      });
      const entry: LedgerEntry = {
        id: `led-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        itemId,
        date,
        time: nowTime(),
        docNumber,
        type: "Stock In",
        description: `Received ${qtyPacks} pack(s) (${qtyBase} ${catalogueItems.find((c) => c.id === itemId)?.baseUnit ?? "units"})`,
        qtyIn: qtyBase,
        qtyOut: 0,
        unitPrice: unitPricePerPack / factor,
        runningBalance: prevTotal + qtyBase,
        link: `/procurement/receive`,
        location: "Main Store",
        source: source ?? (docNumber.startsWith("DSI") ? "Direct Stock-In" : "Purchase Receipt / GRN"),
        reference,
        user,
        approvedBy: "Store Manager",
        remarks,
      };
      return { stockItems: items, ledger: [...s.ledger, entry] };
    });
  },

  issueStock: (issue) => {
    const id = `iss-${Date.now()}`;
    const issueNumber = `ISS-${String(get().issueCounter).padStart(4, "0")}`;
    set((s) => ({ issueCounter: s.issueCounter + 1 }));
    const full: StockIssue = {
      ...issue,
      id,
      issueNumber,
      createdAt: nowIso(),
    };
    const user = issue.requestedBy || ROLE_LABELS[currentRole()];
    const isTransfer = issue.purpose === "Transfer to Outlet" && !!issue.destinationOutlet;
    set((s) => {
      // reduce stock (and move it to the outlet for internal transfers)
      const items = s.stockItems.map((si) => {
        const line = issue.lines.find((l) => l.itemId === si.itemId);
        if (!line) return si;
        const reduce = line.qty;
        let storeStock = si.storeStock;
        const outletStock = { ...si.outletStock };
        if (isTransfer && issue.destinationOutlet) {
          storeStock -= reduce;
          outletStock[issue.destinationOutlet] = (outletStock[issue.destinationOutlet] ?? 0) + reduce;
        } else {
          storeStock -= reduce;
        }
        return {
          ...si,
          storeStock,
          outletStock,
          lastIssueDate: issue.date,
          lastMovementDate: issue.date,
        };
      });

      // Per-item running totals, so multiple lines stay sequential.
      const totals = new Map<string, number>();
      const balanceOf = (itemId: string) => {
        if (!totals.has(itemId)) {
          const si = s.stockItems.find((x) => x.itemId === itemId);
          totals.set(itemId, si ? totalOf(si) : 0);
        }
        return totals.get(itemId) as number;
      };

      const newEntries: LedgerEntry[] = [];
      issue.lines.forEach((line) => {
        const si = s.stockItems.find((x) => x.itemId === line.itemId);
        if (!si) return;
        const after = balanceOf(line.itemId) - line.qty;
        totals.set(line.itemId, after);
        newEntries.push({
          id: `led-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          itemId: line.itemId,
          date: issue.date,
          time: nowTime(),
          docNumber: issueNumber,
          type: isTransfer ? "Transfer Out" : "Stock Out",
          description: `${issue.purpose}${issue.destinationOutlet ? ` → ${issue.destinationOutlet}` : ""} (${issue.department})`,
          qtyIn: 0,
          qtyOut: line.qty,
          unitPrice: si.avgCost,
          runningBalance: after,
          link: `/stock/issue`,
          location: "Main Store",
          destination: isTransfer ? issue.destinationOutlet : undefined,
          source: isTransfer
            ? "Stock Transfer OUT"
            : issue.purpose === "Wastage"
            ? "Wastage"
            : issue.purpose === "Transfer to Outlet"
            ? "Stock Transfer OUT"
            : "Issue Stock",
          reference: issue.department,
          user,
          approvedBy: "Store Manager",
          remarks: issue.remarks,
        });

        if (isTransfer && issue.destinationOutlet) {
          const afterIn = after + line.qty;
          totals.set(line.itemId, afterIn);
          newEntries.push({
            id: `led-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            itemId: line.itemId,
            date: issue.date,
            time: nowTime(),
            docNumber: issueNumber,
            type: "Transfer In",
            description: `Transfer in from Main Store (${issue.department})`,
            qtyIn: line.qty,
            qtyOut: 0,
            unitPrice: si.avgCost,
            runningBalance: afterIn,
            link: `/stock/issue`,
            location: issue.destinationOutlet,
            destination: issue.destinationOutlet,
            source: "Stock Transfer IN",
            reference: issue.department,
            user,
            approvedBy: "Store Manager",
            remarks: issue.remarks,
          });
        }
      });
      return { stockItems: items, ledger: [...s.ledger, ...newEntries], issues: [...s.issues, full] };
    });
    return full;
  },

  adjustStock: (adj) => {
    const id = `adj-${Date.now()}`;
    const full: StockAdjustment = { ...adj, id, createdAt: nowIso() };
    const user = ROLE_LABELS[currentRole()];
    const docNumber = `ADJ-${String(get().adjustmentCounter).padStart(4, "0")}`;
    set((s) => {
      const current = s.stockItems.find((x) => x.itemId === adj.itemId);
      const prevTotal = current ? totalOf(current) : 0;
      const prevStore = current?.storeStock ?? 0;
      const newTotal = prevTotal - prevStore + adj.actualStock;
      const items = s.stockItems.map((si) => {
        if (si.itemId !== adj.itemId) return si;
        return {
          ...si,
          storeStock: adj.actualStock,
          lastMovementDate: adj.date,
        };
      });
      const entry: LedgerEntry = {
        id: `led-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        itemId: adj.itemId,
        date: adj.date,
        time: nowTime(),
        docNumber,
        type: "Adjustment",
        description: `${adj.reason}${adj.remarks ? " — " + adj.remarks : ""}`,
        qtyIn: adj.difference > 0 ? adj.difference : 0,
        qtyOut: adj.difference < 0 ? -adj.difference : 0,
        unitPrice: current?.avgCost ?? 0,
        runningBalance: newTotal,
        link: `/stock/adjustment`,
        location: "Main Store",
        source: adj.difference >= 0 ? "Positive Stock Adjustment" : "Negative Stock Adjustment",
        reference: docNumber,
        user,
        approvedBy: "Store Manager",
        remarks: adj.remarks,
      };
      set((s2) => ({ adjustmentCounter: s2.adjustmentCounter + 1 }));
      return { stockItems: items, ledger: [...s.ledger, entry], adjustments: [...s.adjustments, full] };
    });
    return full;
  },

  submitPhysicalCount: (lines, cutOffDate) => {
    const pc: PhysicalCount = {
      id: `pc-${Date.now()}`,
      cutOffDate,
      lines,
      status: "Submitted",
      createdAt: nowIso(),
    };
    set((s) => ({ physicalCounts: [...s.physicalCounts, pc] }));
    return pc;
  },

  recordReusable: ({ itemId, action, qty, reason }) => {
    set((s) => ({
      reusableItems: s.reusableItems.map((r) => {
        if (r.itemId !== itemId) return r;
        const next = { ...r, auditHistory: [...r.auditHistory] };
        if (action === "Breakage") {
          next.available -= qty;
          next.damaged += qty;
        } else if (action === "Loss") {
          next.available -= qty;
          next.lost += qty;
        } else {
          // Count: set available to qty
          next.available = qty;
        }
        next.auditHistory.unshift({
          id: `aud-${Date.now()}`,
          date: today(),
          action,
          qty,
          reason,
        });
        next.lastCount = today();
        return next;
      }),
    }));
  },

  resolveNegative: (itemId, qty, reason) => {
    get().adjustStock({
      date: today(),
      itemId,
      bookStock: get().getStockItem(itemId)?.storeStock ?? 0,
      actualStock: (get().getStockItem(itemId)?.storeStock ?? 0) + qty,
      difference: qty,
      adjustmentValue: qty * (get().getStockItem(itemId)?.avgCost ?? 0),
      reason: "Opening Balance Correction",
      remarks: `Negative stock resolution: ${reason}`,
    });
  },

  updateStockItem: (itemId, patch) => {
    set((s) => ({
      stockItems: s.stockItems.map((si) => (si.itemId === itemId ? { ...si, ...patch } : si)),
    }));
  },
}));

// ---------------------------------------------------------------------------
// The stock store has no role of its own; movements are attributed to the
// role currently selected in the header (the app's global demo identity).
// ---------------------------------------------------------------------------

function currentRole() {
  return useCatalogueStore.getState().role;
}
