"use client";

import { useMemo, useState } from "react";
import { Zap, Building2, Tag } from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useProcurementStore } from "@/store/useProcurementStore";
import { formatINR, ROLE_PERMISSIONS } from "@/lib/procurement-utils";
import { lineAcceptedQty } from "@/lib/receipt-utils";
import { formatNumber } from "@/lib/utils";
import { CataloguePicker } from "@/components/procurement/CataloguePicker";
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
import { Item, PackVariant } from "@/types";

export default function DirectStockInPage() {
  const { items, itemsById, role } = useCatalogueStore();
  const { vendors, vendorPrices, stockIns, createDirectStockIn } = useProcurementStore();

  const [itemId, setItemId] = useState("");
  const [packId, setPackId] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [receivedQty, setReceivedQty] = useState("5");
  const [unitPrice, setUnitPrice] = useState("");
  const [receivedDate, setReceivedDate] = useState("2026-11-28");
  const [challanNumber, setChallanNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const canDirectStockIn = ROLE_PERMISSIONS.canDirectStockIn(role);
  const selectedItem = items.find((i) => i.id === itemId);
  const selectedPack = selectedItem?.packs.find((p) => p.id === packId);

  const directHistory = useMemo(
    () =>
      stockIns
        .filter((s) => s.entryType === "direct_stock_in")
        .sort((a, b) => b.receivedDate.localeCompare(a.receivedDate) || b.createdAt.localeCompare(a.createdAt)),
    [stockIns]
  );

  const prefillPrice = (vId: string, iId: string, pId: string) => {
    const match = vendorPrices.find(
      (vp) => vp.vendorId === vId && vp.itemId === iId && vp.packId === pId
    );
    if (match) setUnitPrice(String(match.unitPrice));
  };

  const handleSelectItem = (item: Item) => {
    setItemId(item.id);
    const firstPack = item.packs[0];
    const pId = firstPack?.id ?? "";
    setPackId(pId);
    const mapped = vendorPrices.find((vp) => vp.itemId === item.id);
    if (mapped) {
      setVendorId(mapped.vendorId);
      setUnitPrice(String(mapped.unitPrice));
    }
    setFeedback(null);
  };

  const handleSelectPack = (pack: PackVariant) => {
    setPackId(pack.id);
    if (vendorId && itemId) prefillPrice(vendorId, itemId, pack.id);
  };

  const handleVendorChange = (vId: string) => {
    setVendorId(vId);
    if (itemId && packId) prefillPrice(vId, itemId, packId);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canDirectStockIn) return;
    const res = createDirectStockIn(
      {
        itemId,
        packId,
        vendorId,
        receivedQty: Number(receivedQty),
        receivedUnitPrice: Number(unitPrice),
        receivedDate,
        challanNumber,
        notes,
      },
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Failed to save direct stock-in." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Direct Stock-In ${res.code} recorded — stock added immediately.`,
    });
    setChallanNumber("");
    setNotes("");
  };

  return (
    <RoleAccessGate
      screen="P12"
      title="Direct Stock-In"
      allowedRolesLabel="Store Keeper, Admin"
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-heading text-2xl font-semibold text-slate-900">
                Direct Stock-In
              </h2>
              <Badge className="bg-violet-100 text-violet-800 border-transparent gap-1">
                <Zap className="h-3 w-3" /> No PR Required
              </Badge>
            </div>
            <p className="text-sm text-slate-500">
              Quick receipt for urgent floor purchases without a purchase request. Accepted into
              stock immediately.
            </p>
          </div>
        </div>

        {!canDirectStockIn && (
          <ReadOnlyRoleNotice message="Only Store Keeper or Admin can record Direct Stock-In entries." />
        )}

        <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

        <form onSubmit={handleSubmit} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">1. Select Catalogue Product, Brand & Pack</CardTitle>
            </CardHeader>
            <CardContent>
              <CataloguePicker
                selectedItemId={itemId}
                selectedPackId={packId}
                onSelectItem={handleSelectItem}
                onSelectPack={handleSelectPack}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">2. Vendor, Quantity & Price</CardTitle>
              <CardDescription>
                Every entry is tagged as Direct Stock-In and released to stock on save.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-4">
                <div className="space-y-1.5 md:col-span-2">
                  <Label className="flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-slate-400" /> Vendor
                  </Label>
                  <Select value={vendorId} onValueChange={handleVendorChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select vendor..." />
                    </SelectTrigger>
                    <SelectContent>
                      {vendors
                        .filter((v) => v.active)
                        .map((v) => (
                          <SelectItem key={v.id} value={v.id}>
                            {v.name} ({v.code})
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Received Qty (packs)</Label>
                  <Input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={receivedQty}
                    onChange={(e) => setReceivedQty(e.target.value)}
                    required
                  />
                  {selectedPack && selectedItem && Number(receivedQty) > 0 && (
                    <p className="text-xs text-slate-500">
                      = {formatNumber(Number(receivedQty) * selectedPack.factor)} {selectedItem.baseUnit}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label className="flex items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5 text-slate-400" /> Unit Price (₹ / pack)
                  </Label>
                  <Input
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="0.00"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Receipt Date</Label>
                  <Input
                    type="date"
                    value={receivedDate}
                    onChange={(e) => setReceivedDate(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Challan / Cash Memo Ref</Label>
                  <Input
                    placeholder="e.g., LC-2026-88"
                    value={challanNumber}
                    onChange={(e) => setChallanNumber(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Notes / Reason for Direct Receipt</Label>
                  <Input
                    placeholder="Urgent kitchen / banquet requirement..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                <div className="text-sm text-slate-600">
                  Total Receipt Value:{" "}
                  <strong className="text-slate-900">
                    {Number(receivedQty) > 0 && Number(unitPrice) > 0
                      ? formatINR(Number(receivedQty) * Number(unitPrice))
                      : "—"}
                  </strong>
                </div>
                <Button
                  type="submit"
                  className="gap-2"
                  disabled={!canDirectStockIn || !itemId || !packId || !vendorId || !(Number(receivedQty) > 0) || !(Number(unitPrice) > 0)}
                >
                  <Zap className="h-4 w-4" /> Save Direct Stock-In
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>

        {/* Direct Stock-In History */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Direct Stock-In Transaction History ({directHistory.length})
            </CardTitle>
            <CardDescription>
              Distinguishable Direct Stock-In records already added to catalogue stock.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                    <th className="pb-3 font-medium">Reference</th>
                    <th className="pb-3 font-medium">Tag</th>
                    <th className="pb-3 font-medium">Product & Pack</th>
                    <th className="pb-3 font-medium">Vendor</th>
                    <th className="pb-3 font-medium">Qty</th>
                    <th className="pb-3 font-medium">Unit Price</th>
                    <th className="pb-3 font-medium">Date</th>
                    <th className="pb-3 font-medium">Stock</th>
                  </tr>
                </thead>
                <tbody>
                  {directHistory.map((entry) => {
                    const item = itemsById[entry.itemId];
                    const pack = item?.packs.find((p) => p.id === entry.packId);
                    const vendor = vendors.find((v) => v.id === entry.vendorId);
                    return (
                      <tr key={entry.id} className="border-b border-slate-50">
                        <td className="py-3 font-mono text-xs font-semibold text-slate-900">
                          {entry.referenceCode}
                        </td>
                        <td className="py-3">
                          <Badge className="bg-violet-100 text-violet-800 border-transparent text-[10px]">
                            Direct Stock-In
                          </Badge>
                        </td>
                        <td className="py-3">
                          <p className="font-medium text-slate-900">{item?.name}</p>
                          <p className="text-xs text-slate-500">
                            {pack?.brand} · {pack?.packSize}
                          </p>
                        </td>
                        <td className="py-3 text-slate-700">{vendor?.name}</td>
                        <td className="py-3">{formatNumber(entry.receivedQty)} packs</td>
                        <td className="py-3">{formatINR(entry.receivedUnitPrice)}</td>
                        <td className="py-3 text-slate-600">{entry.receivedDate}</td>
                        <td className="py-3">
                          {lineAcceptedQty(entry) > 0 ? (
                            <Badge className="bg-emerald-100 text-emerald-800 border-transparent">
                              In stock
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-100 text-amber-800 border-transparent">
                              Historic · not in stock
                            </Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </RoleAccessGate>
  );
}
