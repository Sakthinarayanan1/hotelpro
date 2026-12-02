import { items as catalogueItems } from "@/lib/mock-data";
import type { StockItem, LedgerEntry, ReusableItem, StockOutlet } from "@/types";

const OUTLETS: StockOutlet[] = ["Main Store", "Outlet A", "Outlet B"];

export const stockItems: StockItem[] = catalogueItems.slice(0, 24).map((it, idx) => {
  const base = it.baseUnit;
  // Varied stock levels
  const storeStock = [120, 45, 0, 8, 200, 60, 15, 300, 2, 90, 55, 0, 18, 75, 220, 12, 40, 0, 150, 33, 7, 110, 6, 180][idx % 24];
  const outletA = [10, 5, 0, 0, 25, 8, 0, 40, 0, 12, 6, 0, 2, 10, 30, 0, 5, 0, 20, 4, 0, 15, 1, 22][idx % 24];
  const outletB = [4, 2, 0, 0, 10, 3, 0, 15, 0, 5, 3, 0, 1, 4, 12, 0, 2, 0, 8, 2, 0, 6, 0, 9][idx % 24];
  const reorder = [30, 20, 50, 10, 80, 25, 10, 100, 5, 40, 20, 30, 8, 30, 60, 6, 15, 20, 50, 12, 5, 40, 4, 60][idx % 24];
  const daily = [5, 2, 8, 1, 12, 3, 1, 15, 0.5, 6, 2, 4, 1, 3, 8, 0.8, 2, 3, 7, 1.5, 1, 5, 0.6, 9][idx % 24];
  const avgCost = it.avgCost || it.lastCost || 10;
  // negative stock for a couple of items
  const neg = idx === 2 || idx === 11;
  return {
    itemId: it.id,
    storeStock: neg ? -3 : storeStock,
    outletStock: { "Main Store": 0, "Outlet A": outletA, "Outlet B": outletB },
    avgCost,
    reorderLevel: reorder,
    dailyConsumption: daily,
    lastPurchaseDate: "2026-09-28",
    lastIssueDate: "2026-10-02",
    lastMovementDate: "2026-10-02",
    firstNegativeDate: neg ? "2026-09-30" : undefined,
    negativeCause: neg ? "Missing Receipt" : undefined,
    isReusable: false,
  };
});

// Additional stocked products used by housekeeping / department requests so
// those request types have real availability to verify against.
const EXTRA_STOCKED: Array<{
  id: string;
  store: number;
  outletA: number;
  outletB: number;
  reorder: number;
  daily: number;
}> = [
  { id: "item-61", store: 24, outletA: 6, outletB: 3, reorder: 12, daily: 1.5 },
  { id: "item-62", store: 18, outletA: 4, outletB: 2, reorder: 10, daily: 1 },
  { id: "item-63", store: 90, outletA: 24, outletB: 12, reorder: 40, daily: 6 },
  { id: "item-64", store: 60, outletA: 18, outletB: 10, reorder: 30, daily: 4 },
];

EXTRA_STOCKED.forEach((extra) => {
  const catalogueItem = catalogueItems.find((c) => c.id === extra.id);
  if (!catalogueItem) return;
  stockItems.push({
    itemId: extra.id,
    storeStock: extra.store,
    outletStock: { "Main Store": 0, "Outlet A": extra.outletA, "Outlet B": extra.outletB },
    avgCost: catalogueItem.avgCost || catalogueItem.lastCost || 10,
    reorderLevel: extra.reorder,
    dailyConsumption: extra.daily,
    lastPurchaseDate: "2026-09-28",
    lastIssueDate: "2026-10-02",
    lastMovementDate: "2026-10-02",
    isReusable: false,
  });
});

// Fix outletStock Main Store to mirror storeStock? No—storeStock is store-only; outletStock tracks outlets only.

export const reusableItems: ReusableItem[] = [
  { itemId: "reuse-plate", total: 240, available: 180, inUse: 48, damaged: 8, lost: 4, lastCount: "2026-09-20", auditHistory: [] },
  { itemId: "reuse-glass", total: 360, available: 300, inUse: 45, damaged: 10, lost: 5, lastCount: "2026-09-20", auditHistory: [] },
  { itemId: "reuse-cutlery", total: 600, available: 520, inUse: 60, damaged: 12, lost: 8, lastCount: "2026-09-20", auditHistory: [] },
  { itemId: "reuse-pan", total: 40, available: 32, inUse: 6, damaged: 1, lost: 1, lastCount: "2026-09-20", auditHistory: [] },
  { itemId: "reuse-uniform", total: 80, available: 60, inUse: 15, damaged: 3, lost: 2, lastCount: "2026-09-20", auditHistory: [] },
];

// ---------------------------------------------------------------------------
// Seed ledger
//
// Every product gets a complete, internally consistent movement history:
// opening balances per location, goods receipts, direct stock-ins, issues,
// internal outlet transfers and (for some items) count adjustments. Opening
// and outbound quantities are *derived* from each product's current balances
// so the closing ledger balance always equals Stock Visibility — no
// hardcoded transaction rows.
// ---------------------------------------------------------------------------

export const seedLedger: LedgerEntry[] = [];
let seq = 1;

const MAIN_STORE: StockOutlet = "Main Store";

function day(month: string, d: number) {
  return `2026-${month}-${String(d).padStart(2, "0")}`;
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

const PEOPLE = {
  receipt: "Ravi Kumar",
  issue: "Anita Sharma",
  transfer: "Ravi Kumar",
  adjustment: "Suresh Menon",
  approve: "Meera Iyer",
};

stockItems.forEach((si, idx) => {
  const catalogueItem = catalogueItems.find((c) => c.id === si.itemId);
  const uom = catalogueItem?.baseUnit ?? "units";
  const cost = si.avgCost;
  const store = si.storeStock;
  const outletA = si.outletStock["Outlet A"] ?? 0;
  const outletB = si.outletStock["Outlet B"] ?? 0;
  const reorder = si.reorderLevel;
  const isNegative = store < 0;

  // Outlet stock is replenished from the Main Store during the period.
  const transferA = outletA > 0 ? Math.max(1, Math.ceil(outletA / 2)) : 0;
  const transferB = outletB > 0 ? Math.max(1, Math.ceil(outletB / 2)) : 0;
  const openingA = outletA - transferA;
  const openingB = outletB - transferB;

  const openingStore = Math.max(6, Math.round(Math.max(store, 0) * 0.75)) + 8;
  let grnQty = Math.max(6, Math.round(Math.max(Math.max(store, 0), reorder) * 0.35));
  const directQty = Math.max(4, Math.round(Math.max(Math.max(store, 0), reorder) * 0.18));
  const adjustmentQty = !isNegative && idx % 4 === 0 ? (idx % 8 === 0 ? 3 : -2) : 0;

  // Issues are derived so Closing = Opening + IN - OUT + Adjustments.
  let issueQty =
    openingStore +
    openingA +
    openingB +
    grnQty +
    directQty +
    adjustmentQty -
    (store + outletA + outletB);
  if (issueQty < 1) {
    grnQty += 1 - issueQty + 4;
    issueQty =
      openingStore +
      openingA +
      openingB +
      grnQty +
      directQty +
      adjustmentQty -
      (store + outletA + outletB);
  }
  const issue1 = Math.max(1, Math.round(issueQty * 0.55));
  const issue2 = issueQty - issue1;

  const grnUnitCost = round2(cost * (1 + ((idx % 5) - 2) * 0.012));
  const grnNumber = `GRN-${String(910 + idx).padStart(4, "0")}`;
  const poNumber = `PO_${String(41 + idx).padStart(4, "0")}`;
  const dsiNumber = `DSI-${String(100 + idx).padStart(4, "0")}`;
  const issueNumber1 = `ISS-${String(700 + idx * 2).padStart(4, "0")}`;
  const issueNumber2 = `ISS-${String(701 + idx * 2).padStart(4, "0")}`;
  const transferNumber = `TRF-${String(300 + idx).padStart(4, "0")}`;
  const adjustmentNumber = `ADJ-${String(200 + idx).padStart(4, "0")}`;
  const requestNumber = `REQ_${String(2100 + idx).padStart(4, "0")}`;
  const countNumber = `PC-2026-09-${String(idx + 1).padStart(2, "0")}`;

  let balance = 0;
  const push = (entry: Omit<LedgerEntry, "id" | "runningBalance">) => {
    balance += entry.qtyIn - entry.qtyOut;
    seedLedger.push({ ...entry, id: `led-${seq++}`, runningBalance: balance });
  };

  push({
    itemId: si.itemId,
    date: day("09", 15),
    time: "08:00",
    docNumber: "OPEN-BAL",
    type: "Opening Balance",
    description: `Opening balance — Main Store (${uom})`,
    qtyIn: openingStore,
    qtyOut: 0,
    unitPrice: cost,
    location: MAIN_STORE,
    source: "Opening Balance",
    reference: "FY 2026-27 opening",
    user: PEOPLE.receipt,
    remarks: "Carried forward from the previous inventory period",
  });

  if (openingA > 0) {
    push({
      itemId: si.itemId,
      date: day("09", 15),
      time: "08:05",
      docNumber: "OPEN-BAL-A",
      type: "Opening Balance",
      description: `Opening balance — Outlet A (${uom})`,
      qtyIn: openingA,
      qtyOut: 0,
      unitPrice: cost,
      location: "Outlet A",
      source: "Opening Balance",
      reference: "FY 2026-27 opening",
      user: PEOPLE.receipt,
    });
  }
  if (openingB > 0) {
    push({
      itemId: si.itemId,
      date: day("09", 15),
      time: "08:10",
      docNumber: "OPEN-BAL-B",
      type: "Opening Balance",
      description: `Opening balance — Outlet B (${uom})`,
      qtyIn: openingB,
      qtyOut: 0,
      unitPrice: cost,
      location: "Outlet B",
      source: "Opening Balance",
      reference: "FY 2026-27 opening",
      user: PEOPLE.receipt,
    });
  }

  push({
    itemId: si.itemId,
    date: day("09", 20),
    time: "10:15",
    docNumber: grnNumber,
    type: "Stock In",
    description: `Goods receipt from vendor (${grnQty} ${uom})`,
    qtyIn: grnQty,
    qtyOut: 0,
    unitPrice: grnUnitCost,
    location: MAIN_STORE,
    source: "Purchase Receipt / GRN",
    reference: poNumber,
    user: PEOPLE.receipt,
    approvedBy: PEOPLE.approve,
    remarks: `Received against ${poNumber}`,
  });

  push({
    itemId: si.itemId,
    date: day("09", 24),
    time: "12:40",
    docNumber: issueNumber1,
    type: "Stock Out",
    description: `Kitchen issue — Main Kitchen (${issue1} ${uom})`,
    qtyIn: 0,
    qtyOut: issue1,
    unitPrice: cost,
    location: MAIN_STORE,
    source: "Issue Stock",
    reference: requestNumber,
    user: PEOPLE.issue,
    approvedBy: PEOPLE.approve,
    remarks: "Issued to Main Kitchen",
  });

  push({
    itemId: si.itemId,
    date: day("09", 27),
    time: "11:05",
    docNumber: dsiNumber,
    type: "Stock In",
    description: `Direct stock-in without PO (${directQty} ${uom})`,
    qtyIn: directQty,
    qtyOut: 0,
    unitPrice: cost,
    location: MAIN_STORE,
    source: "Direct Stock-In",
    reference: `INV-${String(520 + idx).padStart(4, "0")}`,
    user: PEOPLE.receipt,
    approvedBy: PEOPLE.approve,
    remarks: "Direct purchase accepted at the store counter",
  });

  if (issue2 > 0) {
    push({
      itemId: si.itemId,
      date: day("09", 29),
      time: "18:20",
      docNumber: issueNumber2,
      type: "Stock Out",
      description: `Department issue — F&B service (${issue2} ${uom})`,
      qtyIn: 0,
      qtyOut: issue2,
      unitPrice: cost,
      location: MAIN_STORE,
      source: "Department Issue",
      reference: requestNumber,
      user: PEOPLE.issue,
      approvedBy: PEOPLE.approve,
      remarks: "Issued for F&B service",
    });
  }

  if (transferA > 0) {
    push({
      itemId: si.itemId,
      date: day("10", 1),
      time: "15:20",
      docNumber: transferNumber,
      type: "Transfer Out",
      description: `Transfer to Outlet A (${transferA} ${uom})`,
      qtyIn: 0,
      qtyOut: transferA,
      unitPrice: cost,
      location: MAIN_STORE,
      destination: "Outlet A",
      source: "Stock Transfer OUT",
      reference: `${transferNumber}-A`,
      user: PEOPLE.transfer,
      approvedBy: PEOPLE.approve,
      remarks: "Internal transfer — no purchase or consumption",
    });
    push({
      itemId: si.itemId,
      date: day("10", 1),
      time: "15:25",
      docNumber: transferNumber,
      type: "Transfer In",
      description: `Received from Main Store — Outlet A (${transferA} ${uom})`,
      qtyIn: transferA,
      qtyOut: 0,
      unitPrice: cost,
      location: "Outlet A",
      destination: "Outlet A",
      source: "Stock Transfer IN",
      reference: `${transferNumber}-A`,
      user: PEOPLE.transfer,
      approvedBy: PEOPLE.approve,
      remarks: "Internal transfer — no purchase or consumption",
    });
  }

  if (transferB > 0) {
    push({
      itemId: si.itemId,
      date: day("10", 1),
      time: "16:10",
      docNumber: transferNumber,
      type: "Transfer Out",
      description: `Transfer to Outlet B (${transferB} ${uom})`,
      qtyIn: 0,
      qtyOut: transferB,
      unitPrice: cost,
      location: MAIN_STORE,
      destination: "Outlet B",
      source: "Stock Transfer OUT",
      reference: `${transferNumber}-B`,
      user: PEOPLE.transfer,
      approvedBy: PEOPLE.approve,
      remarks: "Internal transfer — no purchase or consumption",
    });
    push({
      itemId: si.itemId,
      date: day("10", 1),
      time: "16:15",
      docNumber: transferNumber,
      type: "Transfer In",
      description: `Received from Main Store — Outlet B (${transferB} ${uom})`,
      qtyIn: transferB,
      qtyOut: 0,
      unitPrice: cost,
      location: "Outlet B",
      destination: "Outlet B",
      source: "Stock Transfer IN",
      reference: `${transferNumber}-B`,
      user: PEOPLE.transfer,
      approvedBy: PEOPLE.approve,
      remarks: "Internal transfer — no purchase or consumption",
    });
  }

  if (adjustmentQty !== 0) {
    push({
      itemId: si.itemId,
      date: day("10", 3),
      time: "17:10",
      docNumber: adjustmentNumber,
      type: "Adjustment",
      description:
        adjustmentQty > 0
          ? `Physical count surplus (${adjustmentQty} ${uom})`
          : `Physical count shortfall (${-adjustmentQty} ${uom})`,
      qtyIn: adjustmentQty > 0 ? adjustmentQty : 0,
      qtyOut: adjustmentQty < 0 ? -adjustmentQty : 0,
      unitPrice: cost,
      location: MAIN_STORE,
      source: adjustmentQty > 0 ? "Positive Stock Adjustment" : "Negative Stock Adjustment",
      reference: countNumber,
      user: PEOPLE.adjustment,
      approvedBy: PEOPLE.approve,
      remarks: "Correction posted from the physical count sheet",
    });
  }
});

// Reusable item catalogue entries (fake items not in catalogue)
export const REUSABLE_CATALOGUE = [
  { id: "reuse-plate", name: "Dinner Plate", category: "Crockery" },
  { id: "reuse-glass", name: "Water Glass", category: "Crockery" },
  { id: "reuse-cutlery", name: "Cutlery Set", category: "Cutlery" },
  { id: "reuse-pan", name: "Cooking Pan", category: "Kitchen Equipment" },
  { id: "reuse-uniform", name: "Chef Uniform", category: "Uniforms" },
];
