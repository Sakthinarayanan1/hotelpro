"use client";

import { useMemo, useState } from "react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const REASONS = ["Physical Count Correction", "Damage", "Stock Loss", "Expired Items", "Opening Balance Correction", "Other"];

export default function StockAdjustmentPage() {
  const { items, itemsById } = useCatalogueStore();
  const stockItems = useStockStore((s) => s.stockItems);
  const adjustStock = useStockStore((s) => s.adjustStock);

  const [itemId, setItemId] = useState("");
  const [actual, setActual] = useState<number>(0);
  const [reason, setReason] = useState(REASONS[0]);
  const [remarks, setRemarks] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const si = stockItems.find((s) => s.itemId === itemId);
  const item = itemId ? itemsById[itemId] : null;
  const book = si?.storeStock ?? 0;
  const diff = actual - book;
  const value = diff * (si?.avgCost ?? 0);

  const handleSubmit = () => {
    if (!itemId) return;
    adjustStock({
      date: new Date().toISOString().slice(0, 10),
      itemId,
      bookStock: book,
      actualStock: actual,
      difference: diff,
      adjustmentValue: value,
      reason: reason as any,
      remarks,
    });
    setFeedback(`Adjustment recorded: ${diff >= 0 ? "+" : ""}${diff} ${item?.baseUnit ?? "units"}. New stock ${actual}.`);
    setItemId("");
    setActual(0);
    setRemarks("");
  };

  return (
    <RoleAccessGate screen="S5" title="Stock Adjustment" allowedRolesLabel="Store, Owner, Admin">
      <div className="space-y-6">
        <div>
          <h2 className="font-heading text-2xl font-semibold text-slate-900">S5 · Stock Adjustment</h2>
          <p className="text-sm text-slate-500">Correct stock balances with a full audit trail.</p>
        </div>
        <Card><CardContent className="space-y-4 p-6">
          <div>
            <Label>Product</Label>
            <Select value={itemId} onValueChange={setItemId}>
              <SelectTrigger><SelectValue placeholder="Select product" /></SelectTrigger>
              <SelectContent>
                {items.slice(0, 40).map((it) => <SelectItem key={it.id} value={it.id}>{it.name} ({it.sku})</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {item && si && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <div><Label>Book Stock</Label><Input value={book} disabled /></div>
                <div><Label>Actual Counted</Label><Input type="number" value={actual} onChange={(e) => setActual(Number(e.target.value))} /></div>
                <div><Label>Difference</Label><Input value={`${diff >= 0 ? "+" : ""}${diff}`} disabled /></div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><Label>Adjustment Value (₹)</Label><Input value={value.toFixed(2)} disabled /></div>
                <div>
                  <Label>Reason</Label>
                  <Select value={reason} onValueChange={setReason}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{REASONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div><Label>Remarks</Label><Input value={remarks} onChange={(e) => setRemarks(e.target.value)} /></div>
              <div className="rounded-md bg-slate-50 p-3 text-sm text-slate-600">
                Before: {book} {item.baseUnit} → After: {actual} {item.baseUnit}
              </div>
            </>
          )}
          {feedback && <p className="text-sm text-emerald-600">{feedback}</p>}
          <div className="flex justify-end">
            <Button disabled={!itemId} onClick={handleSubmit}>Confirm Adjustment</Button>
          </div>
        </CardContent></Card>
      </div>
    </RoleAccessGate>
  );
}
