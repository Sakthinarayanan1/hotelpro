"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowLeft, FileSpreadsheet, Send } from "lucide-react";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { formatINR, formatRoleLabel, ROLE_PERMISSIONS } from "@/lib/procurement-utils";
import {
  CartLine,
  MultiItemCatalogueSelector,
} from "@/components/procurement/MultiItemCatalogueSelector";
import { RoleAccessGate, ReadOnlyRoleNotice } from "@/components/procurement/RoleAccessCard";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const PAYMENT_TERMS = ["Net 7", "Net 15", "Net 30", "Net 45", "Net 60", "COD"];

function defaultDeliveryDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  return date.toISOString().slice(0, 10);
}

export default function CreateDirectPurchaseOrderPage() {
  const router = useRouter();
  const { vendors, createDirectPurchaseOrder } = useProcurementStore();
  const role = useCatalogueStore((s) => s.role);

  const [vendorId, setVendorId] = useState("");
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState(defaultDeliveryDate());
  const [paymentTerms, setPaymentTerms] = useState("Net 30");
  const [remarks, setRemarks] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const canCreate = ROLE_PERMISSIONS.canPlacePurchaseOrder(role);
  const activeVendors = vendors.filter((v) => v.active);
  const selectedVendor = vendors.find((v) => v.id === vendorId);

  const orderTotal = cart.reduce((sum, line) => sum + (line.unitPrice ?? 0) * line.qty, 0);
  const missingPriceCount = cart.filter((line) => !line.unitPrice || line.unitPrice <= 0).length;

  const handleVendorChange = (value: string) => {
    setVendorId(value);
    const vendor = vendors.find((v) => v.id === value);
    if (vendor?.paymentTerms) setPaymentTerms(vendor.paymentTerms);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) {
      setFeedback({
        type: "error",
        message: "Your current role cannot create purchase orders.",
      });
      return;
    }

    const res = createDirectPurchaseOrder(
      {
        vendorId,
        items: cart.map((line) => ({
          itemId: line.itemId,
          packId: line.packId,
          orderedQty: line.qty,
          unitPrice: line.unitPrice ?? 0,
          remarks: line.remarks,
        })),
        expectedDeliveryDate,
        paymentTerms,
        remarks,
      },
      role
    );

    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Failed to create purchase order." });
      return;
    }
    router.push(`/procurement/orders/${res.id}`);
  };

  return (
    <RoleAccessGate
      screen="PO_NEW"
      title="Create Direct Purchase Order"
      allowedRolesLabel="Purchase Manager, Admin"
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Link href="/procurement/orders">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <h2 className="font-heading text-2xl font-semibold text-slate-900">
                Create Direct Purchase Order
              </h2>
              <p className="text-sm text-slate-500">
                Raise a vendor purchase order directly, without a purchase requisition.
              </p>
            </div>
          </div>
          <Badge variant="outline">Created by: {formatRoleLabel(role)}</Badge>
        </div>

        {!canCreate && (
          <ReadOnlyRoleNotice message="Only Purchase Manager or Admin can create direct purchase orders." />
        )}

        <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

        {/* Order Details */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileSpreadsheet className="h-4 w-4 text-primary" /> 1. Order Details
            </CardTitle>
            <CardDescription>
              Select the vendor and delivery terms, then add the products to order.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Vendor</Label>
                <Select value={vendorId} onValueChange={handleVendorChange}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select vendor" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeVendors.map((vendor) => (
                      <SelectItem key={vendor.id} value={vendor.id}>
                        {vendor.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Expected Delivery Date</Label>
                <Input
                  type="date"
                  value={expectedDeliveryDate}
                  onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Payment Terms</Label>
                <Select value={paymentTerms} onValueChange={setPaymentTerms}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_TERMS.map((term) => (
                      <SelectItem key={term} value={term}>
                        {term}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Order Remarks</Label>
                <Input
                  placeholder="e.g., Festive buffet stock"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                />
              </div>
            </div>

            {selectedVendor && (
              <div className="mt-4 rounded-lg border border-blue-100 bg-blue-50/50 p-3 text-xs text-blue-900">
                {selectedVendor.name} · {selectedVendor.code} · {selectedVendor.paymentTerms} ·
                GSTIN <span className="font-mono">{selectedVendor.gstin}</span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Line Items */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">2. Select Products & Enter Unit Prices</CardTitle>
            <CardDescription>
              Search the Catalogue, adjust pack sizes & quantities, and set the vendor price
              per pack.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <MultiItemCatalogueSelector
              cart={cart}
              onChangeCart={setCart}
              mode="direct_po"
              vendorId={vendorId || undefined}
            />
          </CardContent>
        </Card>

        {/* Submission Footer */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-col-reverse gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="text-sm text-slate-600">
            <strong>{cart.length}</strong> product{cart.length !== 1 ? "s" : ""} ·{" "}
            <strong>{cart.reduce((sum, line) => sum + line.qty, 0)}</strong> total packs · Order
            value <strong className="text-slate-900">{formatINR(orderTotal)}</strong>
            {missingPriceCount > 0 && (
              <p className="mt-1 flex items-center gap-1.5 text-xs text-amber-700">
                <AlertCircle className="h-3.5 w-3.5" />
                {missingPriceCount} line{missingPriceCount !== 1 ? "s" : ""} still need a unit
                price.
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/procurement/orders">
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </Link>
            <Button
              type="submit"
              className="gap-1.5"
              disabled={
                !canCreate ||
                !vendorId ||
                cart.length === 0 ||
                missingPriceCount > 0
              }
            >
              <Send className="h-4 w-4" /> Create Purchase Order
            </Button>
          </div>
        </form>
      </div>
    </RoleAccessGate>
  );
}
