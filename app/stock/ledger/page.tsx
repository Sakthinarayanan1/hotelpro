"use client";

import { useMemo, useState } from "react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function StockLedgerPage() {
  const { items, itemsById } = useCatalogueStore();
  const ledger = useStockStore((s) => s.ledger);
  const [itemId, setItemId] = useState(items[0]?.id ?? "");
  const [q, setQ] = useState("");
  const [type, setType] = useState("All");

  const entries = useMemo(() => {
    return ledger
      .filter((l) => l.itemId === itemId)
      .filter((l) => (type === "All" ? true : l.type === type))
      .filter((l) => !q || l.docNumber.toLowerCase().includes(q.toLowerCase()) || l.description.toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => (a.date < b.date ? -1 : 1));
  }, [ledger, itemId, type, q]);

  const exportCsv = () => {
    const header = "Date,Doc,Type,Description,Qty In,Qty Out,Unit Price,Balance";
    const rows = entries.map((e) => `${e.date},${e.docNumber},${e.type},"${e.description}",${e.qtyIn},${e.qtyOut},${e.unitPrice},${e.runningBalance}`);
    const blob = new Blob([header + "\n" + rows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ledger-${itemId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <RoleAccessGate screen="S3" title="Stock Ledger" allowedRolesLabel="Store, Accounts, Admin">
      <div className="space-y-6">
        <div>
          <h2 className="font-heading text-2xl font-semibold text-slate-900">S3 · Stock Ledger</h2>
          <p className="text-sm text-slate-500">Append-only transaction history per product.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Select value={itemId} onValueChange={setItemId}>
            <SelectTrigger className="w-[260px]"><SelectValue placeholder="Product" /></SelectTrigger>
            <SelectContent>
              {items.slice(0, 40).map((it) => <SelectItem key={it.id} value={it.id}>{it.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {["All", "Stock In", "Stock Out", "Adjustment", "Transfer In", "Transfer Out", "Opening Balance"].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
            </SelectContent>
          </Select>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search doc/description" className="max-w-xs" />
          <Button variant="outline" onClick={exportCsv}>Export CSV</Button>
        </div>
        <Card><CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left">Date</th>
                <th className="px-3 py-2 text-left">Doc No.</th>
                <th className="px-3 py-2 text-left">Type</th>
                <th className="px-3 py-2 text-left">Description</th>
                <th className="px-3 py-2 text-right">In</th>
                <th className="px-3 py-2 text-right">Out</th>
                <th className="px-3 py-2 text-right">Price</th>
                <th className="px-3 py-2 text-right">Balance</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} className="border-t border-slate-100">
                  <td className="px-3 py-2">{e.date}</td>
                  <td className="px-3 py-2 font-mono text-xs">{e.docNumber}</td>
                  <td className="px-3 py-2">{e.type}</td>
                  <td className="px-3 py-2 text-slate-600">{e.description}</td>
                  <td className="px-3 py-2 text-right text-emerald-600">{e.qtyIn || "—"}</td>
                  <td className="px-3 py-2 text-right text-red-600">{e.qtyOut || "—"}</td>
                  <td className="px-3 py-2 text-right">₹{e.unitPrice.toFixed(2)}</td>
                  <td className="px-3 py-2 text-right font-semibold">{e.runningBalance}</td>
                </tr>
              ))}
              {entries.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-slate-500">No ledger entries.</td></tr>}
            </tbody>
          </table>
        </CardContent></Card>
      </div>
    </RoleAccessGate>
  );
}
