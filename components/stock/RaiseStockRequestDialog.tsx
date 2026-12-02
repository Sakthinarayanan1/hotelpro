"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import type {
  StockItem,
  StockOutlet,
  StockRequestPriority,
  StockRequestType,
} from "@/types";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { stockAt, useStockIssueStore } from "@/store/useStockIssueStore";
import {
  ISSUE_STORES,
  STOCK_DEPARTMENTS,
  STOCK_PURPOSES,
  STOCK_REQUEST_TYPES,
  formatQty,
  identityForRole,
  todayIso,
} from "@/lib/stock-issue-utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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

interface RaiseStockRequestDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (code: string) => void;
}

interface DraftLine {
  itemId: string;
  qty: number;
}

export function RaiseStockRequestDialog({
  open,
  onOpenChange,
  onCreated,
}: RaiseStockRequestDialogProps) {
  const role = useCatalogueStore((s) => s.role);
  const itemsById = useCatalogueStore((s) => s.itemsById);
  const stockItems = useStockStore((s) => s.stockItems);
  const raiseRequest = useStockIssueStore((s) => s.raiseRequest);

  const [type, setType] = useState<StockRequestType>("Kitchen Stock Request");
  const [department, setDepartment] = useState("Main Kitchen");
  const [sourceStore, setSourceStore] = useState<StockOutlet>("Main Store");
  const [destinationStore, setDestinationStore] = useState<StockOutlet>("Outlet A");
  const [priority, setPriority] = useState<StockRequestPriority>("Normal");
  const [requiredDate, setRequiredDate] = useState(() =>
    typeof window === "undefined"
      ? todayIso()
      : new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [purpose, setPurpose] = useState<string>(STOCK_PURPOSES[0]);
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [error, setError] = useState<string | null>(null);

  const identity = identityForRole(role);
  const isTransfer = type === "Store-to-Store Transfer Request";

  useEffect(() => {
    if (!open) {
      setLines([]);
      setError(null);
      setNotes("");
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

  const updateQty = (itemId: string, qty: number) =>
    setLines((ls) => ls.map((l) => (l.itemId === itemId ? { ...l, qty } : l)));

  const submit = () => {
    setError(null);
    if (lines.length === 0) {
      setError("Add at least one product to the request.");
      return;
    }
    if (lines.some((l) => !Number.isFinite(l.qty) || l.qty <= 0)) {
      setError("Every requested quantity must be greater than zero.");
      return;
    }
    const result = raiseRequest(
      {
        type,
        department: isTransfer ? destinationStore : department,
        sourceStore,
        destinationStore: isTransfer ? destinationStore : undefined,
        priority,
        requiredDate,
        purpose: isTransfer ? "Outlet Replenishment" : purpose,
        notes,
        items: lines.map((l) => ({ itemId: l.itemId, requestedQty: l.qty })),
      },
      role
    );
    if (!result.ok) {
      setError(result.error ?? "Could not submit the request.");
      return;
    }
    setLines([]);
    setNotes("");
    onOpenChange(false);
    onCreated(result.code ?? "Request");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New Stock Request</DialogTitle>
          <DialogDescription>
            Submit a request for kitchen, department or store-to-store stock.
            Availability is verified by the Store Keeper or Store Manager before
            anything is issued.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Request Type</Label>
            <Select
              value={type}
              onValueChange={(v) => {
                const next = v as StockRequestType;
                setType(next);
                if (next === "Department Stock Request") setDepartment("Housekeeping");
                if (next === "Kitchen Stock Request") setDepartment("Main Kitchen");
                setError(null);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STOCK_REQUEST_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>{isTransfer ? "Destination Store" : "Department"}</Label>
            {isTransfer ? (
              <Select
                value={destinationStore}
                onValueChange={(v) => setDestinationStore(v as StockOutlet)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ISSUE_STORES.filter((s) => s !== sourceStore).map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Select value={department} onValueChange={setDepartment}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STOCK_DEPARTMENTS.filter((d) => d !== "Main Store").map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Source Store</Label>
            <Select
              value={sourceStore}
              onValueChange={(v) => {
                const next = v as StockOutlet;
                setSourceStore(next);
                if (destinationStore === next) {
                  setDestinationStore(
                    ISSUE_STORES.find((s) => s !== next) ?? "Outlet A"
                  );
                }
              }}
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
            <Label>Priority</Label>
            <Select
              value={priority}
              onValueChange={(v) => setPriority(v as StockRequestPriority)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Low">Low</SelectItem>
                <SelectItem value="Normal">Normal</SelectItem>
                <SelectItem value="Urgent">Urgent</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Required Date</Label>
            <Input
              type="date"
              value={requiredDate}
              min={todayIso()}
              onChange={(e) => setRequiredDate(e.target.value)}
            />
          </div>

          {!isTransfer && (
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
          )}

          <div className="space-y-1.5 sm:col-span-2">
            <Label>Purpose / Remarks</Label>
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Banquet dinner for 120 covers"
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
            <table className="w-full min-w-[540px] text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Product</th>
                  <th className="px-3 py-2 text-right font-medium">Available</th>
                  <th className="px-3 py-2 text-right font-medium">Requested Qty</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => {
                  const item = itemsById[line.itemId];
                  const available = stockAt(stockMap[line.itemId], sourceStore);
                  const short = line.qty > available;
                  return (
                    <tr key={line.itemId} className="border-t border-slate-100">
                      <td className="px-3 py-2">
                        <p className="font-medium text-slate-800">{item?.name}</p>
                        <p className="text-xs text-slate-500">
                          {item?.sku} · {item?.baseUnit}
                        </p>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span
                          className={
                            available > 0
                              ? "text-slate-600"
                              : "font-medium text-red-600"
                          }
                        >
                          {formatQty(available)} {item?.baseUnit}
                        </span>
                        {short && (
                          <Badge variant="destructive" className="ml-1">
                            Short
                          </Badge>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Input
                          type="number"
                          min={0.01}
                          step="any"
                          value={line.qty}
                          onChange={(e) =>
                            updateQty(line.itemId, Number(e.target.value))
                          }
                          className="ml-auto h-8 w-24 text-right"
                          aria-label={`Requested quantity for ${item?.name}`}
                        />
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

        {lines.length === 0 && (
          <div className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500">
            <Plus className="h-4 w-4" /> Search above to add products to this request.
          </div>
        )}

        <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
          <p>
            Requested by <strong>{identity.name}</strong> · {identity.role} ·{" "}
            {isTransfer
              ? `${sourceStore} → ${destinationStore}`
              : `${sourceStore} → ${department}`}
          </p>
          <p className="mt-1 text-slate-500">
            Stock is not deducted on submission or approval. It moves only when the
            issue or transfer is confirmed.
          </p>
        </div>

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
            Submit Request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
