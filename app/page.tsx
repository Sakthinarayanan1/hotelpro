"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronDown,
  ChevronRight,
  Package,
  Filter,
  Grid3X3,
  List,
  Eye,
} from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { getStockLevel, stockLevelColor, formatCurrency, formatNumber } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ItemImage } from "@/components/catalogue/ItemImage";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export default function CatalogueBrowser() {
  const {
    categories,
    items,
    searchQuery,
    selectedCategoryId,
    setSelectedCategoryId,
    selectedSubCategoryId,
    setSelectedSubCategoryId,
    purchaseTypeFilter,
    setPurchaseTypeFilter,
    stockLevelFilter,
    setStockLevelFilter,
  } = useCatalogueStore();

  const [expandedCats, setExpandedCats] = useState<Set<string>>(new Set(["cat-1"]));
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const toggleExpand = (id: string) => {
    setExpandedCats((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (item.hidden) return false;
      if (selectedCategoryId && item.categoryId !== selectedCategoryId) return false;
      if (selectedSubCategoryId && item.subCategoryId !== selectedSubCategoryId) return false;
      if (purchaseTypeFilter !== "All" && item.purchaseType !== purchaseTypeFilter) return false;
      if (stockLevelFilter !== "All") {
        const level = getStockLevel(item.stock, item.reorderLevel);
        if (level !== stockLevelFilter) return false;
      }
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const match =
          item.name.toLowerCase().includes(q) ||
          item.sku.toLowerCase().includes(q) ||
          item.packs.some((p) => p.brand.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [items, selectedCategoryId, selectedSubCategoryId, purchaseTypeFilter, stockLevelFilter, searchQuery]);

  const visibleCategories = categories.filter((c) => !c.hidden);

  return (
    <div className="flex gap-6">
      {/* Category Tree */}
      <aside className="hidden w-64 shrink-0 lg:block">
        <Card className="sticky top-24">
          <CardContent className="p-3">
            <div className="mb-3 flex items-center justify-between px-2">
              <h2 className="text-sm font-semibold text-slate-700">Categories</h2>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => {
                  setSelectedCategoryId(null);
                  setSelectedSubCategoryId(null);
                }}
              >
                Clear
              </Button>
            </div>
            <div className="space-y-0.5 max-h-[calc(100vh-220px)] overflow-y-auto">
              {visibleCategories.map((cat) => {
                const isExpanded = expandedCats.has(cat.id);
                const isSelected = selectedCategoryId === cat.id && !selectedSubCategoryId;
                const itemCount = items.filter((i) => i.categoryId === cat.id && !i.hidden).length;
                return (
                  <div key={cat.id}>
                    <button
                      onClick={() => {
                        toggleExpand(cat.id);
                        setSelectedCategoryId(cat.id);
                        setSelectedSubCategoryId(null);
                      }}
                      className={cn(
                        "flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
                        isSelected ? "bg-primary/10 text-primary font-medium" : "hover:bg-slate-50 text-slate-700"
                      )}
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span className="flex-1 truncate">{cat.name}</span>
                      <span className="text-[10px] text-slate-400">{itemCount}</span>
                    </button>
                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="overflow-hidden pl-5"
                        >
                          {cat.subCategories
                            .filter((s) => !s.hidden)
                            .map((sub) => {
                              const subSelected = selectedSubCategoryId === sub.id;
                              const subCount = items.filter(
                                (i) => i.subCategoryId === sub.id && !i.hidden
                              ).length;
                              return (
                                <button
                                  key={sub.id}
                                  onClick={() => {
                                    setSelectedCategoryId(cat.id);
                                    setSelectedSubCategoryId(sub.id);
                                  }}
                                  className={cn(
                                    "flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs transition-colors",
                                    subSelected
                                      ? "bg-primary/10 text-primary font-medium"
                                      : "text-slate-600 hover:bg-slate-50"
                                  )}
                                >
                                  <span className="truncate">{sub.name}</span>
                                  <span className="text-[10px] text-slate-400">{subCount}</span>
                                </button>
                              );
                            })}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </aside>

      {/* Main content */}
      <div className="flex-1 min-w-0">
        {/* Filters */}
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Filter className="h-4 w-4" />
            <span>Filters:</span>
          </div>
          <Select value={purchaseTypeFilter} onValueChange={(v) => setPurchaseTypeFilter(v as any)}>
            <SelectTrigger className="w-[140px] h-9">
              <SelectValue placeholder="Purchase type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All types</SelectItem>
              <SelectItem value="Local">Local</SelectItem>
              <SelectItem value="Import">Import</SelectItem>
              <SelectItem value="Contract">Contract</SelectItem>
              <SelectItem value="Internal">Internal</SelectItem>
            </SelectContent>
          </Select>
          <Select value={stockLevelFilter} onValueChange={setStockLevelFilter}>
            <SelectTrigger className="w-[140px] h-9">
              <SelectValue placeholder="Stock level" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All levels</SelectItem>
              <SelectItem value="In Stock">In Stock</SelectItem>
              <SelectItem value="Low">Low</SelectItem>
              <SelectItem value="Critical">Critical</SelectItem>
              <SelectItem value="Out of Stock">Out of Stock</SelectItem>
            </SelectContent>
          </Select>
          <div className="ml-auto flex items-center gap-2">
            <span className="text-sm text-slate-500">
              {formatNumber(filteredItems.length)} items
            </span>
            <div className="flex rounded-md border border-slate-200 p-0.5">
              <Button
                variant={viewMode === "grid" ? "secondary" : "ghost"}
                size="icon"
                className="h-8 w-8"
                onClick={() => setViewMode("grid")}
              >
                <Grid3X3 className="h-4 w-4" />
              </Button>
              <Button
                variant={viewMode === "list" ? "secondary" : "ghost"}
                size="icon"
                className="h-8 w-8"
                onClick={() => setViewMode("list")}
              >
                <List className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* Items */}
        {filteredItems.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16 text-slate-400">
              <Package className="mb-3 h-12 w-12" />
              <p className="text-sm">No items match your filters</p>
            </CardContent>
          </Card>
        ) : viewMode === "grid" ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {filteredItems.map((item) => {
                const level = getStockLevel(item.stock, item.reorderLevel);
                const cat = categories.find((c) => c.id === item.categoryId);
                return (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                  >
                    <Link href={`/item/${item.id}`}>
                      <Card className="group h-full cursor-pointer transition-shadow hover:shadow-md">
                        <CardContent className="p-4">
                          <div className="mb-3 flex items-start gap-3">
                            <ItemImage
                              src={item.imageUrl}
                              name={item.name}
                              size="md"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-slate-900 group-hover:text-primary transition-colors">
                                    {item.name}
                                  </p>
                                  <p className="text-xs text-slate-400">{item.sku}</p>
                                </div>
                                <Badge className={cn("shrink-0", stockLevelColor(level))}>{level}</Badge>
                              </div>
                              <p className="mt-1 text-xs text-slate-500">
                                {cat?.name} · {item.packs.length} pack{item.packs.length !== 1 ? "s" : ""}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-end justify-between">
                            <div>
                              <p className="text-xs text-slate-400">Stock</p>
                              <p className="text-lg font-semibold text-slate-900">
                                {formatNumber(item.stock)}{" "}
                                <span className="text-xs font-normal text-slate-400">{item.baseUnit}</span>
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-xs text-slate-400">Last cost</p>
                              <p className="text-sm font-medium text-slate-700">
                                {formatCurrency(item.lastCost)}
                              </p>
                            </div>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-1">
                            {item.packs.slice(0, 2).map((p) => (
                              <Badge key={p.id} variant="secondary" className="text-[10px]">
                                {p.brand} · {p.packSize}
                              </Badge>
                            ))}
                            {item.packs.length > 2 && (
                              <Badge variant="outline" className="text-[10px]">
                                +{item.packs.length - 2}
                              </Badge>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    </Link>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        ) : (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                    <th className="px-4 py-3 font-medium">Item</th>
                    <th className="px-4 py-3 font-medium">Category</th>
                    <th className="px-4 py-3 font-medium">Stock</th>
                    <th className="px-4 py-3 font-medium">Level</th>
                    <th className="px-4 py-3 font-medium">Last Cost</th>
                    <th className="px-4 py-3 font-medium">Packs</th>
                    <th className="px-4 py-3 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map((item) => {
                    const level = getStockLevel(item.stock, item.reorderLevel);
                    const cat = categories.find((c) => c.id === item.categoryId);
                    return (
                      <tr key={item.id} className="border-b border-slate-50 hover:bg-slate-50/50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <ItemImage
                              src={item.imageUrl}
                              name={item.name}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="font-medium text-slate-900">{item.name}</p>
                              <p className="text-xs text-slate-400">{item.sku}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{cat?.name}</td>
                        <td className="px-4 py-3">
                          {formatNumber(item.stock)} {item.baseUnit}
                        </td>
                        <td className="px-4 py-3">
                          <Badge className={stockLevelColor(level)}>{level}</Badge>
                        </td>
                        <td className="px-4 py-3">{formatCurrency(item.lastCost)}</td>
                        <td className="px-4 py-3 text-slate-500">{item.packs.length}</td>
                        <td className="px-4 py-3">
                          <Link href={`/item/${item.id}`}>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <Eye className="h-4 w-4" />
                            </Button>
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
