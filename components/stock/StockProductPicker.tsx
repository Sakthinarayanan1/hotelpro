"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { StockOutlet } from "@/types";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { stockAt } from "@/store/useStockIssueStore";
import { formatQty } from "@/lib/stock-issue-utils";
import { Input } from "@/components/ui/input";

interface StockProductPickerProps {
  onPick: (itemId: string) => void;
  excludeIds: string[];
  sourceStore?: StockOutlet;
}

/** Searchable picker limited to products that actually carry stock. */
export function StockProductPicker({
  onPick,
  excludeIds,
  sourceStore = "Main Store",
}: StockProductPickerProps) {
  const stockItems = useStockStore((s) => s.stockItems);
  const itemsById = useCatalogueStore((s) => s.itemsById);
  const [query, setQuery] = useState("");

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stockItems
      .filter((si) => !excludeIds.includes(si.itemId))
      .map((si) => ({ si, item: itemsById[si.itemId] }))
      .filter(({ item }) => {
        if (!item) return false;
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.sku.toLowerCase().includes(q)
        );
      })
      .slice(0, 8);
  }, [stockItems, itemsById, excludeIds, query]);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search products by name or SKU..."
          className="pl-9"
        />
      </div>
      {query && (
        <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-sm">
          {results.map(({ si, item }) => {
            if (!item) return null;
            const available = stockAt(si, sourceStore);
            return (
              <button
                key={si.itemId}
                type="button"
                onClick={() => {
                  onPick(si.itemId);
                  setQuery("");
                }}
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-slate-50"
              >
                <span>
                  <span className="block font-medium text-slate-800">
                    {item.name}
                  </span>
                  <span className="text-xs text-slate-500">
                    {item.sku} · {item.baseUnit}
                  </span>
                </span>
                <span
                  className={
                    available > 0
                      ? "text-xs text-slate-500"
                      : "text-xs font-medium text-red-600"
                  }
                >
                  {formatQty(available)} {item.baseUnit} available
                </span>
              </button>
            );
          })}
          {results.length === 0 && (
            <p className="px-3 py-4 text-center text-xs text-slate-400">
              No stocked products match “{query}”.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
