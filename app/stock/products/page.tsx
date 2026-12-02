"use client";

import { useMemo, useState } from "react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

export default function ProductDetailPage() {
  const { items, itemsById, categories } = useCatalogueStore();
  const stockItems = useStockStore((s) => s.stockItems);
  const ledger = useStockStore((s) => s.ledger);
  const [itemId, setItemId] = useState(items[0]?.id ?? "");
  const [q, setQ] = useState("");

  const item = itemsById[itemId];
  const si = stockItems.find((s) => s.itemId === itemId);
  const cat = categories.find((c) => c.id === item?.categoryId);
  const total = si ? si.storeStock + Object.values(si.outletStock).reduce((a, b) => a + b, 0) : 0;
  const itemLedger = ledger.filter((l) => l.itemId === itemId).sort((a, b) => (a.date < b.date ? -1 : 1));

  const priceData = useMemo(() => {
    return Array.from({ length: 8 }, (_, i) => ({
      month: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug"][i],
      price: Math.round((si?.avgCost ?? 10) * (0.85 + Math.random() * 0.3) * 100) / 100,
    }));
  }, [si]);

  const filteredItems = useMemo(() => {
    const query = q.toLowerCase();
    return items.filter((it) => !query || it.name.toLowerCase().includes(query) || it.sku.toLowerCase().includes(query)).slice(0, 50);
  }, [items, q]);

  return (
    <RoleAccessGate screen="S2" title="Product Detail" allowedRolesLabel="Store, Purchase, Admin">
      <div className="space-y-6">
        <div>
          <h2 className="font-heading text-2xl font-semibold text-slate-900">S2 · Product Detail</h2>
          <p className="text-sm text-slate-500">Stock, cost, price history and movement for a product.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products..." className="max-w-xs" />
          <Select value={itemId} onValueChange={setItemId}>
            <SelectTrigger className="w-[320px]"><SelectValue placeholder="Select product" /></SelectTrigger>
            <SelectContent>
              {filteredItems.map((it) => <SelectItem key={it.id} value={it.id}>{it.name} ({it.sku})</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {item && si && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Current Stock</p><p className="text-2xl font-semibold">{total} {item.baseUnit}</p></CardContent></Card>
              <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Average Cost</p><p className="text-2xl font-semibold">₹{si.avgCost.toFixed(2)}</p></CardContent></Card>
              <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Stock Value</p><p className="text-2xl font-semibold">₹{(total * si.avgCost).toFixed(0)}</p></CardContent></Card>
              <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Reorder Level</p><p className="text-2xl font-semibold">{si.reorderLevel}</p></CardContent></Card>
            </div>
            <Card>
              <CardContent className="p-6">
                <h3 className="mb-3 font-semibold">Product Information</h3>
                <dl className="grid gap-2 sm:grid-cols-2 text-sm">
                  <div><dt className="text-slate-500">Name</dt><dd className="font-medium">{item.name}</dd></div>
                  <div><dt className="text-slate-500">SKU</dt><dd className="font-medium">{item.sku}</dd></div>
                  <div><dt className="text-slate-500">Category</dt><dd className="font-medium">{cat?.name}</dd></div>
                  <div><dt className="text-slate-500">Base Unit</dt><dd className="font-medium">{item.baseUnit}</dd></div>
                  <div><dt className="text-slate-500">Purchase Type</dt><dd className="font-medium">{item.purchaseType}</dd></div>
                  <div><dt className="text-slate-500">Last Purchase</dt><dd className="font-medium">{si.lastPurchaseDate}</dd></div>
                  <div><dt className="text-slate-500">Last Issue</dt><dd className="font-medium">{si.lastIssueDate}</dd></div>
                </dl>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-6">
                <h3 className="mb-3 font-semibold">Price History (mock)</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={priceData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="month" />
                      <YAxis />
                      <Tooltip />
                      <Line type="monotone" dataKey="price" stroke="#2563eb" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-0">
                <div className="border-b border-slate-100 px-4 py-3 font-semibold">Stock Movement History</div>
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-left">Date</th>
                      <th className="px-3 py-2 text-left">Doc</th>
                      <th className="px-3 py-2 text-left">Type</th>
                      <th className="px-3 py-2 text-right">In</th>
                      <th className="px-3 py-2 text-right">Out</th>
                      <th className="px-3 py-2 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {itemLedger.map((e) => (
                      <tr key={e.id} className="border-t border-slate-100">
                        <td className="px-3 py-2">{e.date}</td>
                        <td className="px-3 py-2 font-mono text-xs">{e.docNumber}</td>
                        <td className="px-3 py-2">{e.type}</td>
                        <td className="px-3 py-2 text-right text-emerald-600">{e.qtyIn || "—"}</td>
                        <td className="px-3 py-2 text-right text-red-600">{e.qtyOut || "—"}</td>
                        <td className="px-3 py-2 text-right font-semibold">{e.runningBalance}</td>
                      </tr>
                    ))}
                    {itemLedger.length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-slate-500">No movements.</td></tr>}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </RoleAccessGate>
  );
}
