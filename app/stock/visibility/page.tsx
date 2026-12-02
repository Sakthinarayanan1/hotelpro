"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, ChevronRight } from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { getStockLevel } from "@/lib/utils";
import { RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function StockVisibilityPage() {
  const router = useRouter();
  const { items, categories, itemsById } = useCatalogueStore();
  const stockItems = useStockStore((s) => s.stockItems);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [level, setLevel] = useState("All");

  const rows = useMemo(() => {
    return stockItems.map((si) => {
      const item = itemsById[si.itemId];
      const catObj = categories.find((c) => c.id === item?.categoryId);
      const totalStock = si.storeStock + Object.values(si.outletStock).reduce((a, b) => a + b, 0);
      const status = getStockLevel(totalStock, item?.reorderLevel ?? si.reorderLevel);
      return { si, item, catObj, totalStock, status };
    }).filter((r) => {
      if (!r.item) return false;
      if (q && !r.item.name.toLowerCase().includes(q.toLowerCase()) && !r.item.sku.toLowerCase().includes(q.toLowerCase())) return false;
      if (cat !== "All" && r.catObj?.name !== cat) return false;
      if (level !== "All" && r.status !== level) return false;
      return true;
    });
  }, [stockItems, itemsById, categories, q, cat, level]);

  const totals = useMemo(() => {
    const totalProducts = rows.length;
    const totalValue = rows.reduce((a, r) => a + r.totalStock * r.si.avgCost, 0);
    const available = rows.reduce((a, r) => a + (r.totalStock > 0 ? r.totalStock : 0), 0);
    const low = rows.filter((r) => r.status === "Low" || r.status === "Critical").length;
    const neg = rows.filter((r) => r.totalStock < 0).length;
    return { totalProducts, totalValue, available, low, neg };
  }, [rows]);

  return (
    <RoleAccessGate screen="S1" title="Stock Visibility" allowedRolesLabel="Store, Owner, Admin">
      <div className="space-y-6">
        <div>
          <h2 className="font-heading text-2xl font-semibold text-slate-900">S1 · Stock Visibility</h2>
          <p className="text-sm text-slate-500">Live store and outlet stock across all products.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Total Products</p><p className="text-2xl font-semibold">{totals.totalProducts}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Total Stock Value</p><p className="text-2xl font-semibold">₹{totals.totalValue.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Available Stock</p><p className="text-2xl font-semibold">{totals.available}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Low Stock Items</p><p className="text-2xl font-semibold text-amber-600">{totals.low}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Negative Stock</p><p className="text-2xl font-semibold text-red-600">{totals.neg}</p></CardContent></Card>
        </div>

        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products, SKU..." className="pl-9" />
          </div>
          <select value={cat} onChange={(e) => setCat(e.target.value)} className="h-10 rounded-md border border-slate-200 px-3 text-sm">
            <option>All</option>
            {categories.map((c) => <option key={c.id}>{c.name}</option>)}
          </select>
          <select value={level} onChange={(e) => setLevel(e.target.value)} className="h-10 rounded-md border border-slate-200 px-3 text-sm">
            <option>All</option>
            <option>In Stock</option>
            <option>Low</option>
            <option>Critical</option>
            <option>Out of Stock</option>
          </select>
        </div>

        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left">Product</th>
                    <th className="px-3 py-2 text-left">Category</th>
                    <th className="px-3 py-2 text-right">Store</th>
                    <th className="px-3 py-2 text-right">Outlet A</th>
                    <th className="px-3 py-2 text-right">Outlet B</th>
                    <th className="px-3 py-2 text-right">Total</th>
                    <th className="px-3 py-2 text-right">Avg Cost</th>
                    <th className="px-3 py-2 text-right">Value</th>
                    <th className="px-3 py-2 text-left">Status</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ si, item, totalStock, status }) => (
                    <tr
                      key={si.itemId}
                      onClick={() => router.push(`/stock/visibility/${si.itemId}`)}
                      className="cursor-pointer border-t border-slate-100 hover:bg-blue-50/60"
                      title={`Open stock overview for ${item?.name}`}
                    >
                      <td className="px-3 py-2 font-medium text-blue-700 hover:underline">{item?.name}</td>
                      <td className="px-3 py-2 text-slate-500">{categories.find((c) => c.id === item?.categoryId)?.name}</td>
                      <td className="px-3 py-2 text-right">{si.storeStock}</td>
                      <td className="px-3 py-2 text-right">{si.outletStock["Outlet A"]}</td>
                      <td className="px-3 py-2 text-right">{si.outletStock["Outlet B"]}</td>
                      <td className="px-3 py-2 text-right font-semibold">{totalStock}</td>
                      <td className="px-3 py-2 text-right">₹{si.avgCost.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right">₹{(totalStock * si.avgCost).toFixed(0)}</td>
                      <td className="px-3 py-2">
                        <Badge variant={status === "In Stock" ? "default" : status === "Low" ? "secondary" : "destructive"}>{status}</Badge>
                      </td>
                      <td className="px-3 py-2 text-right text-slate-400">
                        <ChevronRight className="ml-auto h-4 w-4" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </RoleAccessGate>
  );
}
