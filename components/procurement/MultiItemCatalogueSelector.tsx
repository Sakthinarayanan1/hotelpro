"use client";

import { useMemo, useState } from "react";
import {
  Search,
  Plus,
  Trash2,
  AlertTriangle,
  Sparkles,
  CheckSquare,
  ShoppingCart,
  TrendingUp,
  Clock,
  Info,
} from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useProcurementStore } from "@/store/useProcurementStore";
import { formatINR } from "@/lib/procurement-utils";
import { cn, formatNumber, getStockLevel, stockLevelColor } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Item } from "@/types";

export interface CartLine {
  itemId: string;
  packId: string;
  qty: number;
  unitPrice?: number;
  remarks: string;
}

interface MultiItemCatalogueSelectorProps {
  cart: CartLine[];
  onChangeCart: (next: CartLine[]) => void;
  mode?: "requisition" | "direct_po";
  vendorId?: string;
}

export function MultiItemCatalogueSelector({
  cart,
  onChangeCart,
  mode = "requisition",
  vendorId,
}: MultiItemCatalogueSelectorProps) {
  const { items, itemsById, categories } = useCatalogueStore();
  const { stockIns, purchaseRequests, vendorPrices } = useProcurementStore();

  const [tab, setTab] = useState<"search" | "bulk" | "suggestions">("search");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [quickQtys, setQuickQtys] = useState<Record<string, number>>({});
  const [quickPacks, setQuickPacks] = useState<Record<string, string>>({});
  const [bulkSelected, setBulkSelected] = useState<Set<string>>(new Set());
  const [duplicatePrompt, setDuplicatePrompt] = useState<{
    itemId: string;
    packId: string;
    addQty: number;
    itemName: string;
  } | null>(null);

  const visibleCategories = useMemo(
    () => categories.filter((c) => !c.hidden).sort((a, b) => a.order - b.order),
    [categories]
  );

  const getVendorPrice = (itemId: string, packId: string): number | undefined => {
    if (!vendorId) return undefined;
    const match = vendorPrices.find(
      (vp) => vp.vendorId === vendorId && vp.itemId === itemId && vp.packId === packId
    );
    return match?.unitPrice;
  };

  // Search results
  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((item) => {
        if (item.hidden) return false;
        if (categoryFilter !== "all" && item.categoryId !== categoryFilter) return false;
        if (q) {
          const cat = categories.find((c) => c.id === item.categoryId);
          const match =
            item.name.toLowerCase().includes(q) ||
            item.sku.toLowerCase().includes(q) ||
            (cat?.name.toLowerCase().includes(q) ?? false) ||
            item.packs.some((p) => p.brand.toLowerCase().includes(q));
          if (!match) return false;
        }
        return true;
      })
      .slice(0, 30);
  }, [items, categories, categoryFilter, search]);

  // Smart Suggestions
  const smartSuggestions = useMemo(() => {
    const lowStock = items
      .filter((i) => !i.hidden && i.stock <= i.reorderLevel)
      .sort((a, b) => a.stock - b.stock)
      .slice(0, 8);

    const freqMap = new Map<string, number>();
    stockIns.forEach((s) => {
      if (s.entryType === "po_receipt" || s.entryType === "direct_stock_in") {
        freqMap.set(s.itemId, (freqMap.get(s.itemId) ?? 0) + 1);
      }
    });
    const frequent = Array.from(freqMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([id]) => itemsById[id])
      .filter((i): i is Item => Boolean(i));

    const recentIds: string[] = [];
    for (const pr of purchaseRequests) {
      for (const li of pr.items ?? []) {
        if (!recentIds.includes(li.itemId)) recentIds.push(li.itemId);
      }
    }
    const recent = recentIds
      .slice(0, 6)
      .map((id) => itemsById[id])
      .filter((i): i is Item => Boolean(i));

    return { lowStock, frequent, recent };
  }, [items, itemsById, stockIns, purchaseRequests]);

  const getPackForItem = (item: Item) => {
    const chosenId = quickPacks[item.id];
    return item.packs.find((p) => p.id === chosenId) ?? item.packs[0];
  };

  const getQtyForItem = (itemId: string) => {
    const q = quickQtys[itemId];
    return q && q > 0 ? q : 1;
  };

  const handleAddSingle = (item: Item) => {
    const pack = getPackForItem(item);
    if (!pack) return;
    const qty = getQtyForItem(item.id);
    const existingIdx = cart.findIndex(
      (c) => c.itemId === item.id && c.packId === pack.id
    );

    if (existingIdx >= 0) {
      setDuplicatePrompt({
        itemId: item.id,
        packId: pack.id,
        addQty: qty,
        itemName: `${item.name} (${pack.brand} · ${pack.packSize})`,
      });
      return;
    }

    onChangeCart([
      ...cart,
      {
        itemId: item.id,
        packId: pack.id,
        qty,
        unitPrice: getVendorPrice(item.id, pack.id),
        remarks: "",
      },
    ]);
  };

  const confirmIncrementDuplicate = () => {
    if (!duplicatePrompt) return;
    onChangeCart(
      cart.map((c) =>
        c.itemId === duplicatePrompt.itemId && c.packId === duplicatePrompt.packId
          ? { ...c, qty: c.qty + duplicatePrompt.addQty }
          : c
      )
    );
    setDuplicatePrompt(null);
  };

  const handleBulkAddSelected = () => {
    const next = cart.slice();
    bulkSelected.forEach((itemId) => {
      const item = itemsById[itemId];
      if (!item) return;
      const pack = getPackForItem(item);
      if (!pack) return;
      const qty = getQtyForItem(itemId);
      const idx = next.findIndex((c) => c.itemId === itemId && c.packId === pack.id);
      if (idx >= 0) {
        next[idx] = { ...next[idx], qty: next[idx].qty + qty };
      } else {
        next.push({
          itemId,
          packId: pack.id,
          qty,
          unitPrice: getVendorPrice(itemId, pack.id),
          remarks: "",
        });
      }
    });
    onChangeCart(next);
    setBulkSelected(new Set());
  };

  const toggleBulkItem = (itemId: string) => {
    setBulkSelected((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  const updateCartLine = (index: number, patch: Partial<CartLine>) => {
    onChangeCart(
      cart.map((line, i) => (i === index ? { ...line, ...patch } : line))
    );
  };

  const removeCartLine = (index: number) => {
    onChangeCart(cart.filter((_, i) => i !== index));
  };

  const renderItemRow = (item: Item, showCheckbox: boolean) => {
    const cat = categories.find((c) => c.id === item.categoryId);
    const pack = getPackForItem(item);
    const stockLevel = getStockLevel(item.stock, item.reorderLevel);
    const isLow = item.stock <= item.reorderLevel;
    const inCart = cart.some((c) => c.itemId === item.id && c.packId === pack?.id);
    const mappedPrice = pack ? getVendorPrice(item.id, pack.id) : undefined;

    return (
      <div
        key={item.id}
        className={cn(
          "flex flex-col gap-3 rounded-lg border p-3 transition-colors sm:flex-row sm:items-center sm:justify-between",
          isLow ? "border-amber-200 bg-amber-50/30" : "border-slate-200 bg-white"
        )}
      >
        <div className="flex items-start gap-3 min-w-0 flex-1">
          {showCheckbox && (
            <Checkbox
              checked={bulkSelected.has(item.id)}
              onCheckedChange={() => toggleBulkItem(item.id)}
              className="mt-1"
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-medium text-slate-900">{item.name}</p>
              <span className="font-mono text-xs text-slate-400">{item.sku}</span>
              <Badge className={cn("text-[10px]", stockLevelColor(stockLevel))}>
                {formatNumber(item.stock)} {item.baseUnit} ({stockLevel})
              </Badge>
              {inCart && (
                <Badge variant="outline" className="text-[10px] border-primary text-primary">
                  In Cart
                </Badge>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {cat?.name} · Reorder Level: {item.reorderLevel} {item.baseUnit}
              {mappedPrice !== undefined && (
                <span className="ml-2 font-medium text-emerald-700">
                  · Vendor Price: {formatINR(mappedPrice)}/pack
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={pack?.id ?? ""}
            onValueChange={(pId) => setQuickPacks((prev) => ({ ...prev, [item.id]: pId }))}
          >
            <SelectTrigger className="h-8 w-[170px] text-xs">
              <SelectValue placeholder="Pack" />
            </SelectTrigger>
            <SelectContent>
              {item.packs.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.brand} · {p.packSize}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Input
            type="number"
            min="1"
            step="1"
            className="h-8 w-20 text-xs"
            value={getQtyForItem(item.id)}
            onChange={(e) =>
              setQuickQtys((prev) => ({
                ...prev,
                [item.id]: Math.max(1, Number(e.target.value) || 1),
              }))
            }
          />

          {!showCheckbox && (
            <Button
              type="button"
              size="sm"
              className="h-8 gap-1"
              onClick={() => handleAddSingle(item)}
            >
              <Plus className="h-3.5 w-3.5" /> Add Item
            </Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Duplicate Product Guard Banner */}
      {duplicatePrompt && (
        <div className="flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              <strong>{duplicatePrompt.itemName}</strong> is already in your cart. Increase its quantity by{" "}
              <strong>+{duplicatePrompt.addQty}</strong> instead of adding a duplicate line?
            </span>
          </div>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setDuplicatePrompt(null)}>
              Cancel
            </Button>
            <Button type="button" size="sm" onClick={confirmIncrementDuplicate}>
              Increase Quantity (+{duplicatePrompt.addQty})
            </Button>
          </div>
        </div>
      )}

      {/* Selection Tabs */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList className="grid w-full grid-cols-3 sm:w-auto sm:inline-flex">
          <TabsTrigger value="search" className="gap-1.5">
            <Search className="h-3.5 w-3.5" /> Search & Quick Add
          </TabsTrigger>
          <TabsTrigger value="bulk" className="gap-1.5">
            <CheckSquare className="h-3.5 w-3.5" /> Bulk Category Select
          </TabsTrigger>
          <TabsTrigger value="suggestions" className="gap-1.5">
            <Sparkles className="h-3.5 w-3.5" /> Smart Suggestions
          </TabsTrigger>
        </TabsList>

        {/* Search & Category Filter */}
        {(tab === "search" || tab === "bulk") && (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="relative sm:col-span-2">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Search products by name, SKU, brand, or category..."
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger>
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {visibleCategories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <TabsContent value="search" className="mt-3 space-y-2 max-h-80 overflow-y-auto pr-1">
          {searchResults.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              No Catalogue products match your search.
            </p>
          ) : (
            searchResults.map((item) => renderItemRow(item, false))
          )}
        </TabsContent>

        <TabsContent value="bulk" className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
            <span className="text-xs text-slate-600">
              Select multiple items below, adjust quantities, and add all at once.
            </span>
            <Button
              type="button"
              size="sm"
              disabled={bulkSelected.size === 0}
              onClick={handleBulkAddSelected}
              className="gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" /> Add Selected ({bulkSelected.size}) to Cart
            </Button>
          </div>
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {searchResults.map((item) => renderItemRow(item, true))}
          </div>
        </TabsContent>

        <TabsContent value="suggestions" className="mt-4 space-y-5">
          <div>
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-700">
              <AlertTriangle className="h-3.5 w-3.5" /> Low Stock & Below Reorder Level ({smartSuggestions.lowStock.length})
            </h4>
            <div className="space-y-2">
              {smartSuggestions.lowStock.length === 0 ? (
                <p className="text-xs text-slate-400">All items are above reorder level.</p>
              ) : (
                smartSuggestions.lowStock.map((item) => renderItemRow(item, false))
              )}
            </div>
          </div>

          <div>
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-blue-700">
              <TrendingUp className="h-3.5 w-3.5" /> Frequently Purchased
            </h4>
            <div className="space-y-2">
              {smartSuggestions.frequent.map((item) => renderItemRow(item, false))}
            </div>
          </div>

          <div>
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <Clock className="h-3.5 w-3.5" /> Recently Requested
            </h4>
            <div className="space-y-2">
              {smartSuggestions.recent.map((item) => renderItemRow(item, false))}
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* Editable Cart Table */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2">
            <ShoppingCart className="h-4 w-4 text-primary" />
            <h3 className="font-heading text-base font-semibold text-slate-900">
              {mode === "direct_po" ? "Purchase Order Line Items" : "Purchase Request Cart"} ({cart.length})
            </h3>
          </div>
          <span className="text-xs text-slate-500">
            Total Packs: <strong>{cart.reduce((s, c) => s + c.qty, 0)}</strong>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs text-slate-500">
                <th className="p-3 font-medium">Product</th>
                <th className="p-3 font-medium">SKU</th>
                <th className="p-3 font-medium">Category</th>
                <th className="p-3 font-medium">Brand</th>
                <th className="p-3 font-medium">Pack Size</th>
                <th className="p-3 font-medium">Avail. Stock</th>
                <th className="p-3 font-medium">Req. Qty</th>
                <th className="p-3 font-medium">Unit</th>
                {mode === "direct_po" && <th className="p-3 font-medium">Unit Price (₹)</th>}
                <th className="p-3 font-medium">Remarks</th>
                <th className="p-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {cart.length === 0 ? (
                <tr>
                  <td colSpan={mode === "direct_po" ? 11 : 10} className="py-10 text-center text-slate-400">
                    Your cart is empty. Search or select products above to add them.
                  </td>
                </tr>
              ) : (
                cart.map((line, idx) => {
                  const item = itemsById[line.itemId];
                  const cat = categories.find((c) => c.id === item?.categoryId);
                  const pack = item?.packs.find((p) => p.id === line.packId);
                  return (
                    <tr key={`${line.itemId}-${line.packId}-${idx}`} className="border-b border-slate-50">
                      <td className="p-3 font-medium text-slate-900">{item?.name}</td>
                      <td className="p-3 font-mono text-xs text-slate-500">{item?.sku}</td>
                      <td className="p-3 text-xs text-slate-600">{cat?.name}</td>
                      <td className="p-3 text-xs text-slate-700">{pack?.brand ?? "—"}</td>
                      <td className="p-3">
                        {item && (
                          <Select
                            value={line.packId}
                            onValueChange={(newPackId) => {
                              const newPrice = getVendorPrice(line.itemId, newPackId);
                              updateCartLine(idx, {
                                packId: newPackId,
                                ...(newPrice !== undefined ? { unitPrice: newPrice } : {}),
                              });
                            }}
                          >
                            <SelectTrigger className="h-8 w-[120px] text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {item.packs.map((p) => (
                                <SelectItem key={p.id} value={p.id}>
                                  {p.packSize}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </td>
                      <td className="p-3 text-xs text-slate-600">
                        {item ? `${formatNumber(item.stock)} ${item.baseUnit}` : "—"}
                      </td>
                      <td className="p-3">
                        <Input
                          type="number"
                          min="1"
                          step="1"
                          className="h-8 w-20 text-xs"
                          value={line.qty}
                          onChange={(e) =>
                            updateCartLine(idx, {
                              qty: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                        />
                      </td>
                      <td className="p-3 text-xs text-slate-600">
                        packs ({(line.qty * (pack?.factor ?? 1)).toFixed(0)} {item?.baseUnit})
                      </td>
                      {mode === "direct_po" && (
                        <td className="p-3">
                          <Input
                            type="number"
                            min="0.01"
                            step="0.01"
                            className="h-8 w-24 text-xs"
                            value={line.unitPrice ?? ""}
                            onChange={(e) =>
                              updateCartLine(idx, {
                                unitPrice: Number(e.target.value) || 0,
                              })
                            }
                            placeholder="0.00"
                          />
                        </td>
                      )}
                      <td className="p-3">
                        <Input
                          className="h-8 w-36 text-xs"
                          placeholder="Item note..."
                          value={line.remarks}
                          onChange={(e) => updateCartLine(idx, { remarks: e.target.value })}
                        />
                      </td>
                      <td className="p-3 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeCartLine(idx)}
                          title="Remove item"
                        >
                          <Trash2 className="h-4 w-4 text-slate-400 hover:text-red-600" />
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
