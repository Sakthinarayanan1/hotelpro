import { InspectionStatus, PurchaseOrder, StockInEntry } from "@/types/procurement";
import { round2 } from "@/lib/procurement-utils";

/** A receipt is identified by its shared receipt code; legacy single-line receipts fall back to the entry reference. */
export function receiptKey(entry: StockInEntry): string {
  return entry.receiptCode ?? entry.referenceCode;
}

/**
 * Accepted quantity for one line. Receipts recorded before in-P4 inspection fall back to
 * the received quantity; historical entries that never completed acceptance count as zero.
 */
export function lineAcceptedQty(entry: StockInEntry): number {
  if (entry.acceptedQty !== undefined) return entry.acceptedQty;
  return entry.verificationStatus === "Pending Verification" ? 0 : entry.receivedQty;
}

export function lineDamagedQty(entry: StockInEntry): number {
  return entry.damagedQty ?? 0;
}

/** Damaged Amount = Damaged Quantity × Actual Unit Price */
export function lineDamagedAmount(entry: StockInEntry): number {
  return entry.damagedAmount ?? round2(lineDamagedQty(entry) * entry.receivedUnitPrice);
}

/** Accepted Amount = Accepted Quantity × Actual Unit Price */
export function lineAcceptedAmount(entry: StockInEntry): number {
  return entry.acceptedAmount ?? round2(lineAcceptedQty(entry) * entry.receivedUnitPrice);
}

/** Value of the physical delivery, kept for audit even when stock was excluded. */
export function lineReceivedAmount(entry: StockInEntry): number {
  return round2(entry.receivedQty * entry.receivedUnitPrice);
}

/** Inspection outcome for one received line. */
export function lineInspectionStatus(entry: StockInEntry): InspectionStatus {
  if (entry.verificationStatus === "Pending Verification") return "Pending Inspection";
  if (entry.verificationStatus === "Rejected") return "Rejected";
  if (entry.acceptedQty === undefined) return "Accepted";
  if (lineAcceptedQty(entry) <= 0) return "Rejected";
  return lineDamagedQty(entry) > 0 ? "Partially Accepted" : "Accepted";
}

/** Roll a receipt's lines up into one inspection status. */
export function receiptInspectionStatus(lines: StockInEntry[]): InspectionStatus {
  const statuses = lines.map(lineInspectionStatus);
  if (statuses.some((s) => s === "Pending Inspection")) return "Pending Inspection";
  if (statuses.every((s) => s === "Rejected")) return "Rejected";
  if (statuses.some((s) => s === "Partially Accepted" || s === "Rejected")) {
    return "Partially Accepted";
  }
  return "Accepted";
}

export interface ReceiptSummary {
  receiptCode: string;
  poId?: string;
  requestId?: string;
  vendorId: string;
  receivedDate: string;
  receivedBy: string;
  createdAt: string;
  lines: StockInEntry[];
  productCount: number;
  receivedQty: number;
  damagedQty: number;
  acceptedQty: number;
  rejectedQty: number;
  receivedAmount: number;
  damagedAmount: number;
  acceptedAmount: number;
  inspectionStatus: InspectionStatus;
}

export function groupReceipts(stockIns: StockInEntry[]): ReceiptSummary[] {
  const byReceipt = new Map<string, StockInEntry[]>();

  for (const entry of stockIns) {
    if (entry.entryType !== "po_receipt") continue;
    const key = receiptKey(entry);
    const existing = byReceipt.get(key);
    if (existing) existing.push(entry);
    else byReceipt.set(key, [entry]);
  }

  const receipts: ReceiptSummary[] = [];
  byReceipt.forEach((lines, receiptCode) => {
    const first = lines[0];

    receipts.push({
      receiptCode,
      poId: first.poId,
      requestId: first.requestId,
      vendorId: first.vendorId,
      receivedDate: first.receivedDate,
      receivedBy: first.createdBy,
      createdAt: first.createdAt,
      lines,
      productCount: lines.length,
      receivedQty: round2(lines.reduce((sum, l) => sum + l.receivedQty, 0)),
      damagedQty: round2(lines.reduce((sum, l) => sum + lineDamagedQty(l), 0)),
      acceptedQty: round2(lines.reduce((sum, l) => sum + lineAcceptedQty(l), 0)),
      rejectedQty: round2(
        lines.reduce((sum, l) => sum + Math.max(0, l.receivedQty - lineAcceptedQty(l)), 0)
      ),
      receivedAmount: round2(lines.reduce((sum, l) => sum + lineReceivedAmount(l), 0)),
      damagedAmount: round2(lines.reduce((sum, l) => sum + lineDamagedAmount(l), 0)),
      acceptedAmount: round2(lines.reduce((sum, l) => sum + lineAcceptedAmount(l), 0)),
      inspectionStatus: receiptInspectionStatus(lines),
    });
  });

  return receipts.sort(
    (a, b) => b.receivedDate.localeCompare(a.receivedDate) || b.createdAt.localeCompare(a.createdAt)
  );
}

/** All goods receipts recorded against a Purchase Order. */
export function poReceiptEntries(stockIns: StockInEntry[], poId: string): StockInEntry[] {
  return stockIns.filter((s) => s.entryType === "po_receipt" && s.poId === poId);
}

/** Accepted goods value for a Purchase Order — the vendor bill baseline. */
export function poAcceptedValue(stockIns: StockInEntry[], poId: string): number {
  return round2(
    poReceiptEntries(stockIns, poId).reduce((sum, entry) => sum + lineAcceptedAmount(entry), 0)
  );
}

export interface POReceiptProgress {
  products: number;
  orderedQty: number;
  receivedQty: number;
  remainingQty: number;
  started: boolean;
  fullyReceived: boolean;
}

export function poReceiptProgress(po: PurchaseOrder): POReceiptProgress {
  const orderedQty = round2(po.items.reduce((sum, li) => sum + li.orderedQty, 0));
  const receivedQty = round2(po.items.reduce((sum, li) => sum + li.receivedQty, 0));
  const remainingQty = round2(
    po.items.reduce((sum, li) => sum + Math.max(0, li.orderedQty - li.receivedQty), 0)
  );

  return {
    products: po.items.length,
    orderedQty,
    receivedQty,
    remainingQty,
    started: receivedQty > 0,
    fullyReceived: remainingQty <= 0,
  };
}
