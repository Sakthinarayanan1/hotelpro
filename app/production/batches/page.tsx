"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Flame, Eye, Plus, BookOpen } from "lucide-react";
import { useRecipeStore } from "@/store/useRecipeStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { canPerform } from "@/lib/permissions";
import { formatINR } from "@/lib/procurement-utils";
import { batchStatusBadgeClass, getApprovedVersion } from "@/lib/recipe-utils";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function ProductionBatchesListPage() {
  const role = useCatalogueStore((s) => s.role);
  const { recipes, batches, createProductionBatch } = useRecipeStore();

  const [statusFilter, setStatusFilter] = useState("all");
  const [newOpen, setNewOpen] = useState(false);
  const [recipeId, setRecipeId] = useState(
    recipes.find((r) => getApprovedVersion(r))?.id ?? ""
  );
  const [outlet, setOutlet] = useState("Main Kitchen");
  const [plannedQty, setPlannedQty] = useState("20");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const canExecute = canPerform(role, "production.execute");
  const approvedRecipes = useMemo(
    () => recipes.filter((r) => Boolean(getApprovedVersion(r))),
    [recipes]
  );

  const filtered = useMemo(
    () =>
      batches
        .filter((b) => statusFilter === "all" || b.status === statusFilter)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [batches, statusFilter]
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createProductionBatch(
      {
        recipeId,
        outlet,
        plannedDate: "2026-12-02",
        plannedQty: Number(plannedQty) || 1,
      },
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Failed to create batch." });
      return;
    }
    setFeedback({ type: "success", message: `Batch ${res.code} created.` });
    setNewOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-2xl font-semibold text-slate-900">
            Production Batch Execution
          </h2>
          <p className="text-sm text-slate-500">
            Start batches, deduct raw materials from Module 3 stock, follow SOPs, and submit to Quality Check.
          </p>
        </div>
        <Button className="gap-2" onClick={() => setNewOpen(true)}>
          <Plus className="h-4 w-4" /> New Production Batch
        </Button>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="flex flex-wrap gap-2">
        {["all", "Ready", "In Progress", "Awaiting Quality Check", "Adjustment Required", "Completed", "Rejected"].map(
          (st) => (
            <Button
              key={st}
              size="sm"
              variant={statusFilter === st ? "default" : "outline"}
              onClick={() => setStatusFilter(st)}
              className="capitalize"
            >
              {st}
            </Button>
          )
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Flame className="h-4 w-4 text-primary" /> Production Batches ({filtered.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Batch #</th>
                <th className="pb-3 font-medium">Recipe (Version)</th>
                <th className="pb-3 font-medium">Outlet</th>
                <th className="pb-3 font-medium">Planned Qty</th>
                <th className="pb-3 font-medium">Actual Output</th>
                <th className="pb-3 font-medium">Std Cost</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((b) => {
                const recipe = recipes.find((r) => r.id === b.recipeId);
                return (
                  <tr key={b.id} className="border-b border-slate-50 hover:bg-slate-50/70">
                    <td className="py-3 font-mono text-xs font-semibold text-primary">
                      <Link href={`/production/batches/${b.id}`} className="hover:underline">
                        {b.batchNumber}
                      </Link>
                    </td>
                    <td className="py-3">
                      <p className="font-medium text-slate-900">{recipe?.name ?? b.recipeId}</p>
                      <p className="text-xs text-slate-500">
                        {recipe?.code} · v{b.versionNumber} (Locked)
                      </p>
                    </td>
                    <td className="py-3 text-slate-600">{b.outlet}</td>
                    <td className="py-3">
                      {b.plannedQty} {b.outputUnit}
                    </td>
                    <td className="py-3 font-medium">
                      {b.actualOutputQty > 0 ? `${b.actualOutputQty} ${b.outputUnit}` : "—"}
                    </td>
                    <td className="py-3">{formatINR(b.standardCost)}</td>
                    <td className="py-3">
                      <Badge className={batchStatusBadgeClass(b.status)}>{b.status}</Badge>
                    </td>
                    <td className="py-3 text-right">
                      <div className="flex justify-end gap-1.5">
                        {recipe && (
                          <Link href={`/recipes/${recipe.id}/sop`}>
                            <Button variant="outline" size="sm" className="gap-1">
                              <BookOpen className="h-3.5 w-3.5" /> SOP
                            </Button>
                          </Link>
                        )}
                        <Link href={`/production/batches/${b.id}`}>
                          <Button size="sm" className="gap-1">
                            <Eye className="h-3.5 w-3.5" /> {canExecute ? "Execute" : "View"}
                          </Button>
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Production Batch</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Approved Recipe</Label>
              <Select value={recipeId} onValueChange={setRecipeId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {approvedRecipes.map((r) => {
                    const v = getApprovedVersion(r)!;
                    return (
                      <SelectItem key={r.id} value={r.id}>
                        {r.code} · {r.name} (v{v.versionNumber})
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Outlet</Label>
                <Input value={outlet} onChange={(e) => setOutlet(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Planned Quantity</Label>
                <Input
                  type="number"
                  min="1"
                  step="0.1"
                  value={plannedQty}
                  onChange={(e) => setPlannedQty(e.target.value)}
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNewOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Create Batch</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
