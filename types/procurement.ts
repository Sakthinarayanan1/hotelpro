export type VendorId = string;

export interface Vendor {
  id: string;
  code: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  gstin: string;
  paymentTerms: string;
  priceTolerancePct: number; // default 2%
  rating?: number; // e.g., 4.6 out of 5
  active: boolean;
  createdAt: string;
}

export interface VendorProductPrice {
  id: string;
  vendorId: string;
  itemId: string;
  packId: string;
  unitPrice: number; // INR per pack
  baseUnitPrice: number; // INR per baseUnit (unitPrice / factor)
  lastQuotedAt: string;
  previousPurchasePrice?: number;
  notes?: string;
}

export type RequisitionPriority = "Low" | "Normal" | "High" | "Urgent";

export type PurchaseRequestStatus =
  | "Draft"
  | "Submitted"
  | "Pending Review"
  | "Approved"
  | "Partially Approved"
  | "Rejected"
  | "Partially Ordered"
  | "Ordered"
  | "Completed"
  // Legacy single-item statuses kept for backward compatibility
  | "Placed"
  | "Quoted"
  | "Delivered"
  | "Cancelled";

export interface PurchaseRequisitionItem {
  id: string;
  itemId: string;
  packId: string;
  requestedQty: number; // in packs
  approvedQty?: number; // editable by Purchase Manager
  orderedQty: number; // cumulative qty placed into POs
  remarks?: string;
  assignedVendorId?: string;
  quotedUnitPrice?: number;
  poId?: string;
  status: "Pending" | "Approved" | "Rejected" | "Ordered" | "Completed";
}

export interface QuantityEditEntry {
  id: string;
  requisitionItemId: string;
  itemName: string;
  oldQty: number;
  newQty: number;
  editedBy: string;
  editedAt: string;
  reason?: string;
}

export interface PurchaseRequest {
  id: string;
  code: string; // REQ_0001...
  department: string; // e.g., "Main Kitchen", "Bakery", "Main Store", "Housekeeping"
  priority: RequisitionPriority;
  items: PurchaseRequisitionItem[];
  // Legacy single-item mirror fields (optional, populated from items[0] for compatibility)
  itemId: string;
  packId: string;
  vendorId: string;
  requestedQty: number;
  requestedDate: string; // YYYY-MM-DD
  status: PurchaseRequestStatus;
  notes?: string;
  rejectionReason?: string;
  createdBy: string;
  createdByRole?: string;
  createdAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  quotedUnitPrice?: number;
  quotedAt?: string;
  quotedBy?: string;
  deliveredAt?: string;
  deliveredBy?: string;
  quantityEditHistory?: QuantityEditEntry[];
}

export type PurchaseOrderStatus =
  | "Draft"
  | "Pending Approval"
  | "Ordered"
  | "Placed"
  | "Acknowledged"
  | "Partially Delivered"
  | "Delivered"
  | "Cancelled";

export type PurchaseOrderSource = "requisition" | "direct";

export interface PurchaseOrderItem {
  id: string;
  requisitionItemId?: string;
  itemId: string;
  packId: string;
  orderedQty: number;
  receivedQty: number;
  unitPrice: number; // INR per pack
  lineTotal: number;
  remarks?: string;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string; // PO_0001...
  sourceType: PurchaseOrderSource;
  requestId?: string; // linked requisition if sourceType === "requisition"
  requestCode?: string;
  /** Reorder request that generated this PO (S7 → P1 workflow) */
  reorderRequestId?: string;
  reorderRequestCode?: string;
  vendorId: string;
  items: PurchaseOrderItem[];
  subtotal: number;
  totalAmount: number;
  orderDate: string; // YYYY-MM-DD
  expectedDeliveryDate: string; // YYYY-MM-DD
  paymentTerms: string;
  remarks?: string;
  status: PurchaseOrderStatus;
  createdBy: string;
  createdByRole: string;
  createdAt: string;
}

export type StockInEntryType = "po_receipt" | "direct_stock_in" | "issue" | "adjustment";
export type VerificationStatus = "Pending Verification" | "Verified" | "Rejected";

export type DamageReason =
  | "Broken"
  | "Expired"
  | "Packaging Damaged"
  | "Spoiled"
  | "Quality Issue"
  | "Other";

export type InspectionStatus =
  | "Pending Inspection"
  | "Accepted"
  | "Partially Accepted"
  | "Rejected";

export interface StockInEntry {
  id: string;
  referenceCode: string;
  receiptCode?: string; // Shared receipt number across all lines of one goods receipt
  entryType: StockInEntryType;
  requestId?: string;
  poId?: string;
  poItemId?: string;
  itemId: string;
  packId: string;
  vendorId: string;
  quotedQty?: number;
  quotedUnitPrice?: number;
  receivedQty: number; // in packs
  /** Damaged / unusable packs found during physical inspection */
  damagedQty?: number;
  /** receivedQty - damagedQty — the only quantity released to stock */
  acceptedQty?: number;
  /** damagedQty x receivedUnitPrice — excluded from stock and from accepted value */
  damagedAmount?: number;
  /** acceptedQty x receivedUnitPrice — the accepted goods value */
  acceptedAmount?: number;
  damageReason?: DamageReason;
  damageRemarks?: string;
  /** File name of the optional damage photo kept with the receipt */
  damagePhotoName?: string;
  inspectionRemarks?: string;
  inspectedBy?: string;
  inspectedAt?: string;
  receivedUnitPrice: number; // INR per pack
  receivedBaseUnitPrice: number; // INR per baseUnit
  receivedDate: string; // YYYY-MM-DD
  isSubstituted?: boolean;
  substitutedBrand?: string;
  substitutedPackSize?: string;
  substitutedFactor?: number;
  substitutionReason?: string;
  challanNumber?: string;
  notes?: string;
  verificationStatus: VerificationStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  verificationRemarks?: string;
  createdBy: string;
  createdAt: string;
}

export type BillStatus = "Pending" | "Approved" | "Cancelled" | "Voided";
export type PaymentStatus = "Unpaid" | "Partly Paid" | "Paid";

export interface VendorBill {
  id: string;
  billNumber: string;
  vendorId: string;
  requestId?: string;
  poId?: string;
  stockInId?: string;
  /** Receipts covered by a Purchase-Order level vendor bill */
  stockInIds?: string[];
  billDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  quotedAmount: number;
  receivedAmount: number;
  billedAmount: number;
  status: BillStatus;
  wasApprovedBeforeVoid?: boolean;
  overrideReason?: string;
  approvedBy?: string;
  approvedAt?: string;
  cancelledBy?: string;
  cancelledAt?: string;
  cancelReason?: string;
  voidReason?: string;
  voidedBy?: string;
  voidedAt?: string;
  notes?: string;
  createdAt: string;
}

export type PaymentMode = "Bank Transfer (NEFT)" | "RTGS" | "UPI" | "Cheque" | "Cash";

export interface VendorPayment {
  id: string;
  billId: string;
  vendorId: string;
  paymentDate: string; // YYYY-MM-DD
  amount: number;
  mode: PaymentMode;
  reference: string;
  notes?: string;
  recordedBy: string;
  createdAt: string;
}

export type CreditNoteReasonType =
  | "Returned Goods"
  | "Price Correction"
  | "Damaged / Short Supply"
  | "Quality Issue";

export interface CreditNote {
  id: string;
  creditNoteNumber: string;
  billId: string;
  vendorId: string;
  date: string; // YYYY-MM-DD
  reasonType: CreditNoteReasonType;
  reason: string;
  amount: number;
  refundRecorded: boolean;
  refundMode?: PaymentMode;
  refundReference?: string;
  createdBy: string;
  createdAt: string;
}

export interface DuplicateBillResolution {
  id: string;
  billIdA: string;
  billIdB: string;
  reason: string;
  status: "pending" | "kept" | "voided";
  resolutionNote?: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

export interface AuditLogEntry {
  id: string;
  entityType: "request" | "purchase_order" | "stock_in" | "bill" | "payment" | "credit_note" | "vendor";
  entityId: string;
  action: string;
  actorRole: string;
  details: string;
  createdAt: string;
}

export type ProcurementScreenId =
  | "P1"
  | "P2"
  | "P3"
  | "P4"
  | "P6"
  | "P7"
  | "P8"
  | "P9"
  | "P10"
  | "P11"
  | "P12"
  | "P13"
  | "P14"
  | "P15"
  | "PO_LIST"
  | "PO_NEW"
  | "PO_DETAIL";
