"use client";

import { useMemo, useState } from "react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export default function SlowStockPage() {
  const { items, itemsById, categories } = useCatalogueStore();
  const stockItems = useStockStore((s) => s.stockItems);
  const [q, setQ] = useState("");
  const [days, setDays] = useState(30);
  const [cat, setCat] = useState("All");

  const rows = useMemo(() => {
    const now = new Date("2026-10-05");
    return stockItems.map((si) => {
      const item = itemsById[si.itemId];
      const catObj = categories.find((c) => c.id === item?.categoryId);
      const total = si.storeStock + Object.values(si.outletStock).reduce((a, b) => a + b, 0);
      const lastMove = new Date(si.lastMovementDate);
      const inactive = Math.round((now.getTime() - lastMove.getTime()) / 86400000);
      return { si, item, catObj, total, value: total * si.avgCost, inactive };
    }).filter((r) => {
      if (!r.item) return false;
      if (r.total <= 0) return false;
      if (r.inactive < days) return false;
      if (q && !r.item.name.toLowerCase().includes(q.toLowerCase())) return false;
      if (cat !== "All" && r.catObj?.name !== cat) return false;
      return true;
    }).sort((a, b) => b.value - a.value);
  }, [stockItems, itemsById, categories, q, days, cat]);

  return (
    <RoleAccessGate screen="S10" title="Slow & Stuck Stock" allowedRolesLabel="Owner, Store, Admin">
      <div className="space-y-6">
        <div>
          <h2 className="font-heading text-2xl font-semibold text-slate-900">S10 · Slow & Stuck Stock</h2>
          <p className="text-sm text-slate-500">Items with no movement for the selected period.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">No Movement</p><p className="text-2xl font-semibold">{rows.length}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Stuck Value</p><p className="text-2xl font-semibold">₹{rows.reduce((a, r) => a + r.value, 0).toFixed(0)}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Longest Inactive</p><p className="text-2xl font-semibold">{rows.length ? Math.max(...rows.map((r) => r.inactive)) : 0}d</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Slow-Moving</p><p className="text-2xl font-semibold">{rows.filter((r) => r.inactive >= 60).length}</p></CardContent></Card>
        </div>
        <div className="flex flex-wrap gap-3">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search..." className="max-w-xs" />
          <select value={cat} onChange={(e) => setCat(e.target.value)} className="h-10 rounded-md border border-slate-200 px-3 text-sm">
            <option>All</option>
            {categories.map((c) => <option key={c.id}>{c.name}</option>)}
          </select>
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="h-10 rounded-md border border-slate-200 px-3 text-sm">
            <option value={30}>30+ days</option>
            <option value={60}>60+ days</option>
            <option value={90}>90+ days</option>
          </select>
        </div>
        <Card><CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left">Product</th>
                <th className="px-3 py-2 text-left">Category</th>
                <th className="px-3 py-2 text-right">Qty</th>
                <th className="px-3 py-2 text-right">Avg Cost</th>
                <th className="px-3 py-2 text-right">Value</th>
                <th className="px-3 py-2 text-left">Last Purchase</th>
                <th className="px-3 py-2 text-left">Last Issue</th>
                <th className="px-3 py-2 text-right">Days Inactive</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ si, item, catObj, total, value, inactive }) => (
                <tr key={si.itemId} className="border-t border-slate-100">
                  <td className="px-3 py-2 font-medium">{item?.name}</td>
                  <td className="px-3 py-2 text-slate-500">{catObj?.name}</td>
                  <td className="px-3 py-2 text-right">{total}</td>
                  <td className="px-3 py-2 text-right">₹{si.avgCost.toFixed(2)}</td>
                  <td className="px-3 py-2 text-right">₹{value.toFixed(0)}</td>
                  <td className="px-3 py-2">{si.lastPurchaseDate}</td>
                  <td className="px-3 py-2">{si.lastIssueDate}</td>
                  <td className="px-3 py-2 text-right">{inactive}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-slate-500">No slow-moving items.</td></tr>}
            </tbody>
          </table>
        </CardContent></Card>
      </div>
    </RoleAccessGate>
  );
}
