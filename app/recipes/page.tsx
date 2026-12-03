"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  Search,
  ChefHat,
  CheckCircle2,
  FileEdit,
  FlaskConical,
  Archive,
  IndianRupee,
  Copy,
  History,
  BookOpen,
  RotateCcw,
  Eye,
} from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useRecipeStore } from "@/store/useRecipeStore";
import { canPerform } from "@/lib/permissions";
import { formatINR } from "@/lib/procurement-utils";
import {
  computeRecipeCost,
  getActiveVersion,
  recipeStatusBadgeClass,
} from "@/lib/recipe-utils";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Recipe } from "@/types/recipes";

export default function RecipeListPage() {
  const router = useRouter();
  const { itemsById, role } = useCatalogueStore();
  const { recipes, duplicateRecipe, resetDemoData } = useRecipeStore();

  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [outputTypeFilter, setOutputTypeFilter] = useState("all");
  const [versionFilter, setVersionFilter] = useState("all");
  const [historyRecipe, setHistoryRecipe] = useState<Recipe | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const canEdit = canPerform(role, "recipe.edit");

  const categories = useMemo(
    () => Array.from(new Set(recipes.map((r) => r.category))).sort(),
    [recipes]
  );

  const stats = useMemo(() => {
    let approved = 0;
    let draft = 0;
    let trial = 0;
    let retired = 0;
    let totalCost = 0;
    for (const r of recipes) {
      const v = getActiveVersion(r);
      if (v.status === "Approved") approved++;
      else if (v.status === "Draft") draft++;
      else if (v.status === "Trial") trial++;
      else if (v.status === "Retired") retired++;
      totalCost += computeRecipeCost(v).totalStandardCost;
    }
    return {
      total: recipes.length,
      approved,
      draft,
      trial,
      retired,
      avgCost: recipes.length > 0 ? totalCost / recipes.length : 0,
    };
  }, [recipes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recipes.filter((r) => {
      const v = getActiveVersion(r);
      const outItem = itemsById[r.outputItemId];
      if (catFilter !== "all" && r.category !== catFilter) return false;
      if (statusFilter !== "all" && v.status !== statusFilter) return false;
      if (outputTypeFilter !== "all" && r.outputType !== outputTypeFilter) return false;
      if (versionFilter === "multi" && r.versions.length < 2) return false;
      if (q) {
        const match =
          r.code.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q) ||
          (outItem?.name.toLowerCase().includes(q) ?? false);
        if (!match) return false;
      }
      return true;
    });
  }, [recipes, catFilter, statusFilter, outputTypeFilter, versionFilter, search, itemsById]);

  const handleDuplicate = (recipeId: string) => {
    const res = duplicateRecipe(recipeId, role);
    if (res.ok) {
      setFeedback({ type: "success", message: `Duplicated as ${res.code} (Draft).` });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-2xl font-semibold text-slate-900">
            Recipe Master & Costing
          </h2>
          <p className="text-sm text-slate-500">
            Manage standard recipes, versions, and costing. Only Approved recipes drive production.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => {
              resetDemoData();
              setFeedback({ type: "success", message: "Demo data reset to initial state." });
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
          </Button>
          {canEdit && (
            <Link href="/recipes/new">
              <Button className="gap-2">
                <Plus className="h-4 w-4" /> Create Recipe
              </Button>
            </Link>
          )}
        </div>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Total Recipes", value: stats.total, icon: ChefHat, color: "text-blue-600 bg-blue-50" },
          { label: "Approved", value: stats.approved, icon: CheckCircle2, color: "text-emerald-600 bg-emerald-50" },
          { label: "Draft", value: stats.draft, icon: FileEdit, color: "text-sky-600 bg-sky-50" },
          { label: "Trial", value: stats.trial, icon: FlaskConical, color: "text-amber-600 bg-amber-50" },
          { label: "Retired", value: stats.retired, icon: Archive, color: "text-slate-600 bg-slate-100" },
          { label: "Avg Batch Cost", value: formatINR(stats.avgCost), icon: IndianRupee, color: "text-violet-600 bg-violet-50" },
        ].map((k) => (
          <Card key={k.label}>
            <CardContent className="flex items-center gap-3 p-4">
              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${k.color}`}>
                <k.icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs text-slate-500">{k.label}</p>
                <p className="truncate text-lg font-semibold text-slate-900">{k.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-3 p-4 md:grid-cols-5">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search recipe code, name, output item..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={catFilter} onValueChange={setCatFilter}>
            <SelectTrigger>
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger>
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="Approved">Approved</SelectItem>
              <SelectItem value="Trial">Trial</SelectItem>
              <SelectItem value="Draft">Draft</SelectItem>
              <SelectItem value="Retired">Retired</SelectItem>
            </SelectContent>
          </Select>
          <Select value={outputTypeFilter} onValueChange={setOutputTypeFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Output Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Output Types</SelectItem>
              <SelectItem value="Finished Dish">Finished Dish</SelectItem>
              <SelectItem value="Semi-Prepared">Semi-Prepared</SelectItem>
            </SelectContent>
          </Select>
          <Select value={versionFilter} onValueChange={setVersionFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Versions" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Versions</SelectItem>
              <SelectItem value="multi">Multi-Version Only</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Recipe Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recipes ({filtered.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Code</th>
                <th className="pb-3 font-medium">Recipe Name</th>
                <th className="pb-3 font-medium">Output Menu Item</th>
                <th className="pb-3 font-medium">Ver.</th>
                <th className="pb-3 font-medium">Output Qty</th>
                <th className="pb-3 font-medium">Standard Cost</th>
                <th className="pb-3 font-medium">Cost / Unit</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 font-medium">Updated</th>
                <th className="pb-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const v = getActiveVersion(r);
                const cost = computeRecipeCost(v);
                const outItem = itemsById[r.outputItemId];
                return (
                  <tr key={r.id} className="border-b border-slate-50 hover:bg-slate-50/70">
                    <td className="py-3 font-mono text-xs font-semibold text-primary">
                      {r.code}
                    </td>
                    <td className="py-3">
                      <p className="font-medium text-slate-900">{r.name}</p>
                      <p className="text-xs text-slate-500">
                        {r.category} · {r.outputType}
                      </p>
                    </td>
                    <td className="py-3 text-xs text-slate-700">
                      {outItem?.name ?? r.outputItemId}
                    </td>
                    <td className="py-3">
                      <Badge variant="outline">v{v.versionNumber}</Badge>
                    </td>
                    <td className="py-3">
                      {v.outputQty} {v.outputUnit}
                    </td>
                    <td className="py-3 font-medium text-slate-900">
                      {formatINR(cost.totalStandardCost)}
                    </td>
                    <td className="py-3 text-slate-700">
                      {formatINR(cost.costPerOutputUnit)} / {v.outputUnit}
                    </td>
                    <td className="py-3">
                      <Badge className={recipeStatusBadgeClass(v.status)}>
                        {v.status}
                      </Badge>
                    </td>
                    <td className="py-3 text-xs text-slate-500">
                      {r.updatedAt.slice(0, 10)}
                    </td>
                    <td className="py-3 text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => router.push(`/recipes/${r.id}`)}
                          title="View / Edit Recipe"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        {canEdit && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDuplicate(r.id)}
                            title="Duplicate Recipe"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setHistoryRecipe(r)}
                          title="Version History"
                        >
                          <History className="h-3.5 w-3.5" />
                        </Button>
                        <Link href={`/recipes/${r.id}/sop`}>
                          <Button variant="ghost" size="sm" title="Open SOP">
                            <BookOpen className="h-3.5 w-3.5" />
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

      {/* Version History Modal */}
      <Dialog open={Boolean(historyRecipe)} onOpenChange={(o) => !o && setHistoryRecipe(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              Version History · {historyRecipe?.code} {historyRecipe?.name}
            </DialogTitle>
            <DialogDescription>
              Approved versions are immutable. Editing creates a new Draft version.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2.5">
            {historyRecipe?.versions
              .slice()
              .sort((a, b) => b.versionNumber - a.versionNumber)
              .map((ver) => (
                <div
                  key={ver.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">Version {ver.versionNumber}</span>
                      <Badge className={recipeStatusBadgeClass(ver.status)}>
                        {ver.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Updated {ver.updatedAt.slice(0, 10)} by {ver.createdBy}
                      {ver.approvedBy ? ` · Approved by ${ver.approvedBy}` : ""}
                    </p>
                    {ver.notes && (
                      <p className="mt-1 text-xs text-slate-600">{ver.notes}</p>
                    )}
                  </div>
                  <span className="font-medium text-slate-900">
                    {formatINR(computeRecipeCost(ver).totalStandardCost)}
                  </span>
                </div>
              ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
