"use client";

import { useMemo, useState } from "react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useStockStore } from "@/store/useStockStore";
import { RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function PhysicalCountPage() {
  const { items, itemsById, categories } = useCatalogueStore();
  const stockItems = useStockStore((s) => s.stockItems);
  const submitPhysicalCount = useStockStore((s) => s.submitPhysicalCount);
  const adjustStock = useStockStore((s) => s.adjustStock);

  const [cutOff] = useState("2026-10-05");
  const [actuals, setActuals] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);

  const lines = useMemo(() => {
    return stockItems.map((si) => {
      const item = itemsById[si.itemId];
      const total = si.storeStock + Object.values(si.outletStock).reduce((a, b) => a + b, 0);
      const actual = actuals[si.itemId] === undefined || actuals[si.itemId] === "" ? null : Number(actuals[si.itemId]);
      return { si, item, expected: total, actual, counted: actual !== null };
    });
  }, [stockItems, itemsById, actuals]);

  const counted = lines.filter((l) => l.counted).length;
  const discrepancies = lines.filter((l) => l.counted && l.actual !== l.expected).length;

  const handleSubmit = () => {
    const pcLines = lines
      .filter((l) => l.counted)
      .map((l) => ({ itemId: l.si.itemId, expected: l.expected, actual: l.actual as number, counted: true }));
    submitPhysicalCount(pcLines, cutOff);
    // create adjustments for discrepancies
    lines.forEach((l) => {
      if (l.counted && l.actual !== l.expected) {
        adjustStock({
          date: new Date().toISOString().slice(0, 10),
          itemId: l.si.itemId,
          bookStock: l.expected,
          actualStock: l.actual as number,
          difference: (l.actual as number) - l.expected,
          adjustmentValue: ((l.actual as number) - l.expected) * (l.si.avgCost),
          reason: "Physical Count Correction",
          remarks: `Physical count cut-off ${cutOff}`,
        });
      }
    });
    setSubmitted(true);
  };

  return (
    <RoleAccessGate screen="S6" title="Physical Count Sheet" allowedRolesLabel="Store (Floor), Admin">
      <div className="space-y-6">
        <div>
          <h2 className="font-heading text-2xl font-semibold text-slate-900">S6 · Physical Count Sheet</h2>
          <p className="text-sm text-slate-500">Cut-off date: {cutOff} (historical demonstration data).</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Total Products</p><p className="text-2xl font-semibold">{lines.length}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Counted</p><p className="text-2xl font-semibold text-emerald-600">{counted}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Pending</p><p className="text-2xl font-semibold text-amber-600">{lines.length - counted}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Discrepancies</p><p className="text-2xl font-semibold text-red-600">{discrepancies}</p></CardContent></Card>
        </div>
        {submitted && <p className="text-sm text-emerald-600">Count submitted. Discrepancies sent to S5.</p>}
        <Card><CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left">Product</th>
                <th className="px-3 py-2 text-left">Category</th>
                <th className="px-3 py-2 text-right">Expected</th>
                <th className="px-3 py-2 text-right">Actual</th>
                <th className="px-3 py-2 text-right">Diff</th>
                <th className="px-3 py-2 text-left">Status</th>
              </tr>
            </thead>
            <tbody>
              {lines.map(({ si, item, expected, actual }) => {
                const diff = actual === null ? 0 : actual - expected;
                return (
                  <tr key={si.itemId} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-medium">{item?.name}</td>
                    <td className="px-3 py-2 text-slate-500">{categories.find((c) => c.id === item?.categoryId)?.name}</td>
                    <td className="px-3 py-2 text-right">{expected}</td>
                    <td className="px-3 py-2 text-right">
                      <Input type="number" value={actuals[si.itemId] ?? ""} onChange={(e) => setActuals((a) => ({ ...a, [si.itemId]: e.target.value }))} className="h-8 w-20 text-right" />
                    </td>
                    <td className={`px-3 py-2 text-right ${diff !== 0 ? "text-red-600 font-semibold" : ""}`}>{actual === null ? "—" : diff}</td>
                    <td className="px-3 py-2">
                      <Badge variant={actual === null ? "secondary" : diff === 0 ? "default" : "destructive"}>
                        {actual === null ? "Pending" : diff === 0 ? "Match" : "Discrepancy"}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent></Card>
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={() => window.print()}>Print Sheet</Button>
          <Button onClick={handleSubmit} disabled={counted === 0}>Submit Discrepancies</Button>
        </div>
      </div>
    </RoleAccessGate>
  );
}
