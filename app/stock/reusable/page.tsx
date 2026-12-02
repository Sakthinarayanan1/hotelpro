"use client";

import { useState } from "react";
import { useStockStore } from "@/store/useStockStore";
import { REUSABLE_CATALOGUE } from "@/lib/stock-mock-data";
import { RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function ReusablePage() {
  const reusableItems = useStockStore((s) => s.reusableItems);
  const recordReusable = useStockStore((s) => s.recordReusable);
  const [actionItem, setActionItem] = useState<string | null>(null);
  const [action, setAction] = useState<"Breakage" | "Loss" | "Count">("Breakage");
  const [qty, setQty] = useState(1);
  const [reason, setReason] = useState("");

  const meta = (id: string) => REUSABLE_CATALOGUE.find((r) => r.id === id);

  return (
    <RoleAccessGate screen="S8" title="Reusable Item Audit" allowedRolesLabel="Store, Admin">
      <div className="space-y-6">
        <div>
          <h2 className="font-heading text-2xl font-semibold text-slate-900">S8 · Reusable Item Audit</h2>
          <p className="text-sm text-slate-500">Track crockery, cutlery, equipment, tools and uniforms.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-5">
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Total Items</p><p className="text-2xl font-semibold">{reusableItems.reduce((a, r) => a + r.total, 0)}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Available</p><p className="text-2xl font-semibold text-emerald-600">{reusableItems.reduce((a, r) => a + r.available, 0)}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">In Use</p><p className="text-2xl font-semibold">{reusableItems.reduce((a, r) => a + r.inUse, 0)}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Damaged</p><p className="text-2xl font-semibold text-amber-600">{reusableItems.reduce((a, r) => a + r.damaged, 0)}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Lost</p><p className="text-2xl font-semibold text-red-600">{reusableItems.reduce((a, r) => a + r.lost, 0)}</p></CardContent></Card>
        </div>
        <Card><CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left">Item</th>
                <th className="px-3 py-2 text-left">Category</th>
                <th className="px-3 py-2 text-right">Total</th>
                <th className="px-3 py-2 text-right">Available</th>
                <th className="px-3 py-2 text-right">In Use</th>
                <th className="px-3 py-2 text-right">Damaged</th>
                <th className="px-3 py-2 text-right">Lost</th>
                <th className="px-3 py-2 text-left">Last Count</th>
                <th className="px-3 py-2 text-left">Action</th>
              </tr>
            </thead>
            <tbody>
              {reusableItems.map((r) => (
                <tr key={r.itemId} className="border-t border-slate-100">
                  <td className="px-3 py-2 font-medium">{meta(r.itemId)?.name}</td>
                  <td className="px-3 py-2 text-slate-500">{meta(r.itemId)?.category}</td>
                  <td className="px-3 py-2 text-right">{r.total}</td>
                  <td className="px-3 py-2 text-right">{r.available}</td>
                  <td className="px-3 py-2 text-right">{r.inUse}</td>
                  <td className="px-3 py-2 text-right">{r.damaged}</td>
                  <td className="px-3 py-2 text-right">{r.lost}</td>
                  <td className="px-3 py-2">{r.lastCount}</td>
                  <td className="px-3 py-2">
                    <Button size="sm" variant="outline" onClick={() => setActionItem(r.itemId)}>Record</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent></Card>

        {actionItem && (
          <Card><CardContent className="space-y-3 p-6">
            <h3 className="font-semibold">Record action for {meta(actionItem)?.name}</h3>
            <div className="flex gap-3">
              <select value={action} onChange={(e) => setAction(e.target.value as any)} className="h-10 rounded-md border border-slate-200 px-3 text-sm">
                <option value="Breakage">Record Breakage</option>
                <option value="Loss">Record Loss</option>
                <option value="Count">Periodic Count</option>
              </select>
              <Input type="number" value={qty} onChange={(e) => setQty(Number(e.target.value))} className="w-24" />
              <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (required for loss)" className="flex-1" />
              <Button onClick={() => { recordReusable({ itemId: actionItem, action, qty, reason }); setActionItem(null); setQty(1); setReason(""); }}>Confirm</Button>
              <Button variant="outline" onClick={() => setActionItem(null)}>Cancel</Button>
            </div>
          </CardContent></Card>
        )}
      </div>
    </RoleAccessGate>
  );
}
