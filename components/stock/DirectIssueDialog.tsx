"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Trash2, Zap } from "lucide-react";
import type { StockItem, StockOutlet } from "@/types";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { stockAt, useStockIssueStore } from "@/store/useStockIssueStore";
import {
  ISSUE_STORES,
  STOCK_DESTINATIONS,
  STOCK_PURPOSES,
  formatQty,
} from "@/lib/stock-issue-utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StockProductPicker } from "@/components/stock/StockProductPicker";

interface DirectIssueDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (code: string) => void;
}

interface DraftLine {
  itemId: string;
  qty: number;
}

export function DirectIssueDialog({
  open,
  onOpenChange,
  onCreated,
}: DirectIssueDialogProps) {
  const role = useCatalogueStore((s) => s.role);
  const itemsById = useCatalogueStore((s) => s.itemsById);
  const stockItems = useStockStore((s) => s.stockItems);
  const directIssue = useStockIssueStore((s) => s.directIssue);

  const [sourceStore, setSourceStore] = useState<StockOutlet>("Main Store");
  const [department, setDepartment] = useState("Main Kitchen");
  const [purpose, setPurpose] = useState<string>(STOCK_PURPOSES[0]);
  const [remarks, setRemarks] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setLines([]);
      setRemarks("");
      setError(null);
    }
  }, [open]);

  const stockMap = useMemo(() => {
    const map: Record<string, StockItem | undefined> = {};
    stockItems.forEach((si) => (map[si.itemId] = si));
    return map;
  }, [stockItems]);

  const addProduct = (itemId: string) => {
    if (lines.some((l) => l.itemId === itemId)) return;
    setLines((ls) => [...ls, { itemId, qty: 1 }]);
    setError(null);
  };

  const submit = () => {
    setError(null);
    if (lines.length === 0) {
      setError("Add at least one product to issue.");
      return;
    }
    for (const line of lines) {
      const available = stockAt(stockMap[line.itemId], sourceStore);
      if (!Number.isFinite(line.qty) || line.qty <= 0) {
        setError("Every quantity must be greater than zero.");
        return;
      }
      if (line.qty > available) {
        setError(
          `Only ${formatQty(available)} ${itemsById[line.itemId]?.baseUnit ?? "units"} available in ${sourceStore}.`
        );
        return;
      }
    }
    const result = directIssue(
      {
        sourceStore,
        department,
        purpose,
        remarks,
        lines,
      },
      role
    );
    if (!result.ok) {
      setError(result.error ?? "Could not record the issue.");
      return;
    }
    onOpenChange(false);
    onCreated(result.code ?? "Direct issue");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-primary" /> Direct Stock Issue
          </DialogTitle>
          <DialogDescription>
            Record an urgent issue when no advance request exists. Stock is
            deducted immediately and posted to the stock ledger.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Source Store</Label>
            <Select
              value={sourceStore}
              onValueChange={(v) => setSourceStore(v as StockOutlet)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ISSUE_STORES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Destination Department</Label>
            <Select value={department} onValueChange={setDepartment}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STOCK_DESTINATIONS.map((d) => (
                  <SelectItem key={d} value={d}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Purpose</Label>
            <Select value={purpose} onValueChange={setPurpose}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STOCK_PURPOSES.map((p) => (
                  <SelectItem key={p} value={p}>
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Remarks</Label>
            <Input
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Reason for the direct issue"
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label>Products</Label>
          <StockProductPicker
            onPick={addProduct}
            excludeIds={lines.map((l) => l.itemId)}
            sourceStore={sourceStore}
          />
        </div>

        {lines.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Product</th>
                  <th className="px-3 py-2 text-right font-medium">Available</th>
                  <th className="px-3 py-2 text-right font-medium">Issue Qty</th>
                  <th className="px-3 py-2 text-right font-medium">Remaining</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => {
                  const item = itemsById[line.itemId];
                  const available = stockAt(stockMap[line.itemId], sourceStore);
                  const remaining = available - line.qty;
                  return (
                    <tr key={line.itemId} className="border-t border-slate-100">
                      <td className="px-3 py-2">
                        <p className="font-medium text-slate-800">{item?.name}</p>
                        <p className="text-xs text-slate-500">
                          {item?.sku} · {item?.baseUnit}
                        </p>
                      </td>
                      <td className="px-3 py-2 text-right text-slate-600">
                        {formatQty(available)} {item?.baseUnit}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Input
                          type="number"
                          min={0.01}
                          step="any"
                          value={line.qty}
                          onChange={(e) =>
                            setLines((ls) =>
                              ls.map((l) =>
                                l.itemId === line.itemId
                                  ? { ...l, qty: Number(e.target.value) }
                                  : l
                              )
                            )
                          }
                          className="ml-auto h-8 w-24 text-right"
                          aria-label={`Issue quantity for ${item?.name}`}
                        />
                      </td>
                      <td
                        className={
                          remaining < 0
                            ? "px-3 py-2 text-right font-semibold text-red-600"
                            : "px-3 py-2 text-right text-slate-600"
                        }
                      >
                        {formatQty(remaining)} {item?.baseUnit}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setLines((ls) =>
                              ls.filter((l) => l.itemId !== line.itemId)
                            )
                          }
                          aria-label={`Remove ${item?.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={lines.length === 0}>
            Confirm Direct Issue
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
