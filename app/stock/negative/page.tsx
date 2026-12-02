"use client";

import { useMemo, useState } from "react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function NegativeStockPage() {
  const { items, itemsById, categories } = useCatalogueStore();
  const stockItems = useStockStore((s) => s.stockItems);
  const resolveNegative = useStockStore((s) => s.resolveNegative);
  const [q, setQ] = useState("");

  const negatives = useMemo(() => {
    return stockItems
      .filter((si) => si.storeStock < 0)
      .map((si) => {
        const item = itemsById[si.itemId];
        const cat = categories.find((c) => c.id === item?.categoryId);
        return { si, item, cat, negQty: Math.abs(si.storeStock) };
      })
      .filter((r) => !q || r.item?.name.toLowerCase().includes(q.toLowerCase()));
  }, [stockItems, itemsById, categories, q]);

  return (
    <RoleAccessGate screen="S9" title="Negative Stock Worklist" allowedRolesLabel="Store, Accounts, Admin">
      <div className="space-y-6">
        <div>
          <h2 className="font-heading text-2xl font-semibold text-slate-900">S9 · Negative Stock Worklist</h2>
          <p className="text-sm text-slate-500">Investigate and resolve negative balances. Never silently reset to zero.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Negative Items</p><p className="text-2xl font-semibold text-red-600">{negatives.length}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Total Negative Qty</p><p className="text-2xl font-semibold">{negatives.reduce((a, r) => a + r.negQty, 0)}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Unresolved</p><p className="text-2xl font-semibold">{negatives.length}</p></CardContent></Card>
        </div>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search..." />
        <Card><CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left">Product</th>
                <th className="px-3 py-2 text-left">Category</th>
                <th className="px-3 py-2 text-right">Balance</th>
                <th className="px-3 py-2 text-right">Negative Qty</th>
                <th className="px-3 py-2 text-left">First Negative</th>
                <th className="px-3 py-2 text-left">Likely Cause</th>
                <th className="px-3 py-2 text-left">Action</th>
              </tr>
            </thead>
            <tbody>
              {negatives.map(({ si, item, cat, negQty }) => (
                <tr key={si.itemId} className="border-t border-slate-100">
                  <td className="px-3 py-2 font-medium">{item?.name}</td>
                  <td className="px-3 py-2 text-slate-500">{cat?.name}</td>
                  <td className="px-3 py-2 text-right text-red-600 font-semibold">{si.storeStock}</td>
                  <td className="px-3 py-2 text-right">{negQty}</td>
                  <td className="px-3 py-2">{si.firstNegativeDate}</td>
                  <td className="px-3 py-2"><Badge variant="secondary">{si.negativeCause ?? "Excess Issue"}</Badge></td>
                  <td className="px-3 py-2">
                    <Button size="sm" variant="outline" onClick={() => resolveNegative(si.itemId, negQty, si.negativeCause ?? "Excess Issue")}>
                      Resolve via S5
                    </Button>
                  </td>
                </tr>
              ))}
              {negatives.length === 0 && (
                <tr><td colSpan={7} className="px-3 py-6 text-center text-slate-500">No negative stock items.</td></tr>
              )}
            </tbody>
          </table>
        </CardContent></Card>
      </div>
    </RoleAccessGate>
  );
}
