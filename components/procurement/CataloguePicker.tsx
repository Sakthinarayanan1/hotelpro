"use client";

import { useMemo, useState } from "react";
import { Search, Package, Check } from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn, formatNumber } from "@/lib/utils";
import { Item, PackVariant } from "@/types";

interface CataloguePickerProps {
  selectedItemId: string;
  selectedPackId: string;
  onSelectItem: (item: Item) => void;
  onSelectPack: (pack: PackVariant) => void;
}

export function CataloguePicker({
  selectedItemId,
  selectedPackId,
  onSelectItem,
  onSelectPack,
}: CataloguePickerProps) {
  const categories = useCatalogueStore((s) => s.categories);
  const items = useCatalogueStore((s) => s.items);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [subCategoryFilter, setSubCategoryFilter] = useState<string>("all");

  const visibleCategories = useMemo(
    () => categories.filter((c) => !c.hidden).sort((a, b) => a.order - b.order),
    [categories]
  );

  const selectedCat = visibleCategories.find((c) => c.id === categoryFilter);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((item) => {
        if (item.hidden) return false;
        if (categoryFilter !== "all" && item.categoryId !== categoryFilter) return false;
        if (subCategoryFilter !== "all" && item.subCategoryId !== subCategoryFilter)
          return false;
        if (q) {
          const match =
            item.name.toLowerCase().includes(q) ||
            item.sku.toLowerCase().includes(q) ||
            item.packs.some((p) => p.brand.toLowerCase().includes(q));
          if (!match) return false;
        }
        return true;
      })
      .slice(0, 24);
  }, [items, categoryFilter, subCategoryFilter, search]);

  const selectedItem = items.find((i) => i.id === selectedItemId);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-1">
          <Label className="mb-1.5 block text-xs text-slate-500">Category</Label>
          <Select
            value={categoryFilter}
            onValueChange={(v) => {
              setCategoryFilter(v);
              setSubCategoryFilter("all");
            }}
          >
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

        <div className="sm:col-span-1">
          <Label className="mb-1.5 block text-xs text-slate-500">Subcategory</Label>
          <Select
            value={subCategoryFilter}
            onValueChange={setSubCategoryFilter}
            disabled={!selectedCat}
          >
            <SelectTrigger>
              <SelectValue placeholder="All Subcategories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Subcategories</SelectItem>
              {selectedCat?.subCategories
                .filter((s) => !s.hidden)
                .map((sub) => (
                  <SelectItem key={sub.id} value={sub.id}>
                    {sub.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>

        <div className="sm:col-span-1">
          <Label className="mb-1.5 block text-xs text-slate-500">Type-to-Search</Label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Name, SKU, or brand..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <Label className="text-xs text-slate-500">
            Catalogue Products (showing {filteredItems.length} matches)
          </Label>
          {selectedItem && (
            <span className="text-xs font-medium text-primary">
              Selected: {selectedItem.name} ({selectedItem.sku})
            </span>
          )}
        </div>
        <div className="grid max-h-56 gap-2 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/50 p-2 sm:grid-cols-2">
          {filteredItems.length === 0 ? (
            <p className="col-span-2 py-6 text-center text-sm text-slate-400">
              No matching Catalogue items found.
            </p>
          ) : (
            filteredItems.map((item) => {
              const cat = categories.find((c) => c.id === item.categoryId);
              const isSelected = item.id === selectedItemId;
              return (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => onSelectItem(item)}
                  className={cn(
                    "flex items-center justify-between rounded-lg border p-2.5 text-left transition-all",
                    isSelected
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  )}
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {item.name}
                      </p>
                    </div>
                    <p className="truncate text-xs text-slate-500">
                      {item.sku} · {cat?.name} · {formatNumber(item.stock)} {item.baseUnit} in stock
                    </p>
                  </div>
                  {isSelected ? (
                    <Check className="h-4 w-4 shrink-0 text-primary" />
                  ) : (
                    <Badge variant="outline" className="shrink-0 text-[10px]">
                      {item.packs.length} packs
                    </Badge>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {selectedItem && (
        <div>
          <Label className="mb-1.5 block text-xs text-slate-500">
            Brand & Pack Size ({selectedItem.baseUnit} base unit)
          </Label>
          <div className="grid gap-2 sm:grid-cols-3">
            {selectedItem.packs.map((pack) => {
              const active = pack.id === selectedPackId;
              return (
                <button
                  type="button"
                  key={pack.id}
                  onClick={() => onSelectPack(pack)}
                  className={cn(
                    "flex items-start gap-2 rounded-lg border p-2.5 text-left transition-all",
                    active
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  )}
                >
                  <Package className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {pack.brand}
                    </p>
                    <p className="text-xs text-slate-500">
                      {pack.packSize} · Factor {pack.factor}× {selectedItem.baseUnit}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
