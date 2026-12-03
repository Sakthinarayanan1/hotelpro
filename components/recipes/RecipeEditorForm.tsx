"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  FlaskConical,
  CopyPlus,
  Lock,
  Search,
} from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useRecipeStore } from "@/store/useRecipeStore";
import { canPerform } from "@/lib/permissions";
import { formatINR, round2 } from "@/lib/procurement-utils";
import {
  computeIngredientLineCost,
  computeRecipeCost,
  getActiveVersion,
  recipeStatusBadgeClass,
} from "@/lib/recipe-utils";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  IngredientPriceBasis,
  IngredientScalingRule,
  QualitySpec,
  Recipe,
  RecipeIngredient,
  RecipeOtherCost,
  RecipeOutputType,
  RecipeOutputUnit,
  SopStep,
} from "@/types/recipes";

const RECIPE_CATEGORIES = [
  "Breakfast",
  "Chutney & Condiments",
  "Gravy & Curries",
  "Rice & Biryani",
  "Bakery & Pastry",
  "Continental Mains",
  "Salads & Cold",
  "Snacks & Starters",
  "Beverages",
  "Asian Kitchen",
  "Sides & Accompaniments",
];

export function RecipeEditorForm({ recipe }: { recipe?: Recipe }) {
  const router = useRouter();
  const { items, itemsById, categories, role } = useCatalogueStore();
  const { saveRecipe } = useRecipeStore();

  const activeVer = recipe ? getActiveVersion(recipe) : undefined;
  const canEdit = canPerform(role, "recipe.edit");
  const isApprovedSource = activeVer?.status === "Approved";

  const [name, setName] = useState(recipe?.name ?? "");
  const [category, setCategory] = useState(recipe?.category ?? "Breakfast");
  const [outputItemId, setOutputItemId] = useState(
    recipe?.outputItemId ?? items[0]?.id ?? ""
  );
  const [outputType, setOutputType] = useState<RecipeOutputType>(
    recipe?.outputType ?? "Finished Dish"
  );
  const [outputQty, setOutputQty] = useState(String(activeVer?.outputQty ?? 10));
  const [outputUnit, setOutputUnit] = useState<RecipeOutputUnit>(
    activeVer?.outputUnit ?? "kg"
  );
  const [expectedYieldPct, setExpectedYieldPct] = useState(
    String(activeVer?.expectedYieldPct ?? 95)
  );
  const [shelfLifeHours, setShelfLifeHours] = useState(
    String(activeVer?.shelfLifeHours ?? 24)
  );
  const [storageInstructions, setStorageInstructions] = useState(
    activeVer?.storageInstructions ?? "Chiller 2°C – 4°C in covered food-grade container"
  );
  const [notes, setNotes] = useState(activeVer?.notes ?? "");

  const [ingredients, setIngredients] = useState<RecipeIngredient[]>(
    activeVer?.ingredients ?? []
  );
  const [otherCosts, setOtherCosts] = useState<RecipeOtherCost[]>(
    activeVer?.otherCosts ?? [
      { id: "oc-1", label: "Fuel / Gas", category: "Fuel / Gas", amount: 40 },
      { id: "oc-2", label: "Kitchen Labour", category: "Labour", amount: 160, labourMinutes: 40 },
      { id: "oc-3", label: "Packaging", category: "Packaging", amount: 20 },
    ]
  );
  const [sopSteps, setSopSteps] = useState<SopStep[]>(activeVer?.sopSteps ?? []);
  const [qualitySpec, setQualitySpec] = useState<QualitySpec>(
    activeVer?.qualitySpec ?? {
      taste: 4,
      salt: 4,
      spice: 3,
      texture: 4,
      colour: 4,
      aroma: 5,
      expectedWeightPerUnit: 1,
      coreTempC: 75,
      dispatchTempC: 65,
    }
  );

  const [ingSearch, setIngSearch] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const matchingCatalogue = useMemo(() => {
    const q = ingSearch.trim().toLowerCase();
    return items
      .filter((i) => !i.hidden)
      .filter(
        (i) =>
          !q ||
          i.name.toLowerCase().includes(q) ||
          i.sku.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [items, ingSearch]);

  // Live costing summary
  const previewCost = useMemo(() => {
    return computeRecipeCost({
      id: "preview",
      recipeId: "preview",
      versionNumber: 1,
      status: "Draft",
      outputQty: Number(outputQty) || 1,
      outputUnit,
      expectedYieldPct: Number(expectedYieldPct) || 100,
      shelfLifeHours: Number(shelfLifeHours) || 24,
      storageInstructions,
      ingredients,
      otherCosts,
      sopSteps,
      qualitySpec,
      createdBy: "Kitchen Head",
      createdAt: "",
      updatedAt: "",
    });
  }, [
    outputQty,
    outputUnit,
    expectedYieldPct,
    shelfLifeHours,
    storageInstructions,
    ingredients,
    otherCosts,
    sopSteps,
    qualitySpec,
  ]);

  const resolveUnitCost = (
    itemId: string,
    basis: IngredientPriceBasis,
    packId?: string
  ): number => {
    const item = itemsById[itemId];
    if (!item) return 0;
    const pack = item.packs.find((p) => p.id === packId) ?? item.packs[0];
    if (basis === "Selected Pack Cost" && pack && pack.factor > 0) {
      return round2(pack.lastCost / pack.factor);
    }
    if (basis === "Exact Brand Cost" && pack) {
      return round2(pack.lastCost);
    }
    return round2(item.avgCost > 0 ? item.avgCost : item.lastCost);
  };

  const addIngredientFromCatalogue = (itemId: string) => {
    const item = itemsById[itemId];
    if (!item) return;
    const firstPack = item.packs[0];
    const basis: IngredientPriceBasis = "Item Average Cost";
    const unitCost = resolveUnitCost(item.id, basis, firstPack?.id);
    setIngredients((prev) => [
      ...prev,
      {
        id: `ing-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        itemId: item.id,
        packId: firstPack?.id,
        brand: firstPack?.brand,
        standardQty: 1,
        unit: item.baseUnit,
        scalingRule: "Batch-based",
        lossPct: 2,
        priceBasis: basis,
        unitCost,
        critical: true,
        isSemiPrepared: false,
      },
    ]);
  };

  const updateIngredient = (
    id: string,
    patch: Partial<RecipeIngredient>
  ) => {
    setIngredients((prev) =>
      prev.map((ing) => {
        if (ing.id !== id) return ing;
        const next = { ...ing, ...patch };
        if (patch.priceBasis || patch.packId) {
          next.unitCost = resolveUnitCost(
            next.itemId,
            next.priceBasis,
            next.packId
          );
        }
        return next;
      })
    );
  };

  const addSopStep = () => {
    setSopSteps((prev) => [
      ...prev,
      {
        id: `sop-${Date.now()}`,
        stepNumber: prev.length + 1,
        instruction: "",
        equipment: "Main Range",
        timeMinutes: 10,
        temperatureC: undefined,
        controlPoint: false,
      },
    ]);
  };

  const moveSopStep = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sopSteps.length) return;
    const copy = sopSteps.slice();
    const tmp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = tmp;
    setSopSteps(copy.map((s, i) => ({ ...s, stepNumber: i + 1 })));
  };

  const handleSave = (
    targetStatus: "Draft" | "Trial",
    createNewVersion = false
  ) => {
    const res = saveRecipe(
      {
        recipeId: recipe?.id,
        name,
        category,
        outputItemId,
        outputType,
        targetStatus,
        createNewVersion,
        versionData: {
          outputQty: Number(outputQty) || 1,
          outputUnit,
          expectedYieldPct: Number(expectedYieldPct) || 95,
          shelfLifeHours: Number(shelfLifeHours) || 24,
          storageInstructions,
          ingredients,
          otherCosts,
          sopSteps,
          qualitySpec,
          notes,
        },
      },
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Failed to save recipe." });
      return;
    }
    setFeedback({
      type: "success",
      message: `${res.code} saved as ${targetStatus}${isApprovedSource || createNewVersion ? " (new Draft/Trial version created; Approved version preserved)" : ""}.`,
    });
    if (!recipe && res.id) {
      router.push(`/recipes/${res.id}`);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link href="/recipes">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-2xl font-semibold text-slate-900">
                {recipe ? `${recipe.code} · ${recipe.name}` : "Create New Recipe"}
              </h2>
              {activeVer && (
                <>
                  <Badge variant="outline">v{activeVer.versionNumber}</Badge>
                  <Badge className={recipeStatusBadgeClass(activeVer.status)}>
                    {activeVer.status}
                  </Badge>
                </>
              )}
            </div>
            <p className="text-sm text-slate-500">
              Link Catalogue ingredients, define SOP control points, and calculate standard costing.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {recipe && (
            <Link href={`/recipes/${recipe.id}/sop`}>
              <Button variant="outline" size="sm">
                Open SOP View (R3)
              </Button>
            </Link>
          )}
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={!canEdit}
            onClick={() => handleSave("Draft", false)}
          >
            <Save className="h-4 w-4" />
            {isApprovedSource ? "Save as New Draft Version" : "Save Draft"}
          </Button>
          {recipe && (
            <Button
              variant="secondary"
              size="sm"
              className="gap-1.5"
              disabled={!canEdit}
              onClick={() => handleSave("Draft", true)}
            >
              <CopyPlus className="h-4 w-4" /> Save New Version
            </Button>
          )}
          <Button
            size="sm"
            className="gap-1.5"
            disabled={!canEdit}
            onClick={() => handleSave("Trial", isApprovedSource)}
          >
            <FlaskConical className="h-4 w-4" /> Submit for Trial
          </Button>
        </div>
      </div>

      {isApprovedSource && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            Active version <strong>v{activeVer?.versionNumber}</strong> is <strong>Approved</strong> and locked for production. Any edits will automatically create a new Draft/Trial version without overwriting v{activeVer?.versionNumber}.
          </span>
        </div>
      )}

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Live Costing Summary */}
      <div className="grid gap-3 sm:grid-cols-5">
        {[
          { label: "Ingredient Cost", value: formatINR(previewCost.ingredientCost) },
          { label: "Other Costs", value: formatINR(previewCost.otherCost) },
          { label: "Total Standard Cost", value: formatINR(previewCost.totalStandardCost), highlight: true },
          { label: `Cost / ${outputUnit}`, value: formatINR(previewCost.costPerOutputUnit) },
          { label: "Expected Yield", value: `${expectedYieldPct}% (${previewCost.effectiveOutputQty} ${outputUnit})` },
        ].map((c) => (
          <Card key={c.label} className={c.highlight ? "border-primary/40 bg-primary/5" : ""}>
            <CardContent className="p-3.5">
              <p className="text-xs text-slate-500">{c.label}</p>
              <p className="mt-1 text-base font-semibold text-slate-900">{c.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Sections Tabs */}
      <Tabs defaultValue="info">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="info">A. Recipe Info</TabsTrigger>
          <TabsTrigger value="ingredients">B. Ingredients ({ingredients.length})</TabsTrigger>
          <TabsTrigger value="other">C. Other Costs ({otherCosts.length})</TabsTrigger>
          <TabsTrigger value="sop">D. SOP Steps ({sopSteps.length})</TabsTrigger>
          <TabsTrigger value="quality">E. Quality Spec</TabsTrigger>
        </TabsList>

        {/* A. Recipe Information */}
        <TabsContent value="info" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recipe Information</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Recipe Code</Label>
                <Input value={recipe?.code ?? "Auto (RCP-XXXX)"} disabled />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">Recipe Name</Label>
                <Input
                  placeholder="e.g., Idli (Steamed Banquet)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Recipe Category</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {RECIPE_CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Output Catalogue Item</Label>
                <Select value={outputItemId} onValueChange={setOutputItemId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {items
                      .filter((i) => !i.hidden)
                      .slice(0, 70)
                      .map((it) => (
                        <SelectItem key={it.id} value={it.id}>
                          {it.name} ({it.sku})
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Output Type</Label>
                <Select
                  value={outputType}
                  onValueChange={(v) => setOutputType(v as RecipeOutputType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Finished Dish">Finished Dish</SelectItem>
                    <SelectItem value="Semi-Prepared">Semi-Prepared</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Output Quantity</Label>
                <Input
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={outputQty}
                  onChange={(e) => setOutputQty(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Output Unit</Label>
                <Select
                  value={outputUnit}
                  onValueChange={(v) => setOutputUnit(v as RecipeOutputUnit)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="kg">kg</SelectItem>
                    <SelectItem value="NOS">NOS</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Expected Yield (%)</Label>
                <Input
                  type="number"
                  min="1"
                  max="100"
                  value={expectedYieldPct}
                  onChange={(e) => setExpectedYieldPct(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Shelf Life (hours)</Label>
                <Input
                  type="number"
                  min="1"
                  value={shelfLifeHours}
                  onChange={(e) => setShelfLifeHours(e.target.value)}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">Storage Instructions</Label>
                <Input
                  value={storageInstructions}
                  onChange={(e) => setStorageInstructions(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Recipe Owner</Label>
                <Input value={recipe?.owner ?? "Kitchen Head"} disabled />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Approved By</Label>
                <Input value={activeVer?.approvedBy ?? "Not yet approved"} disabled />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Version Notes</Label>
                <Input
                  placeholder="Optional revision notes..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* B. Ingredient Lines */}
        <TabsContent value="ingredients" className="mt-4 space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Add Ingredient from Module 1 Catalogue</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="Search Catalogue ingredients by name or SKU..."
                  className="pl-9"
                  value={ingSearch}
                  onChange={(e) => setIngSearch(e.target.value)}
                />
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                {matchingCatalogue.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => addIngredientFromCatalogue(it.id)}
                    className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-left text-xs hover:border-primary hover:bg-primary/5"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="truncate font-medium text-slate-900">{it.name}</p>
                      <p className="text-slate-500">
                        {it.sku} · {it.baseUnit}
                      </p>
                    </div>
                    <Plus className="h-4 w-4 shrink-0 text-primary" />
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Ingredient Lines ({ingredients.length})</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-slate-500">
                    <th className="pb-2.5 font-medium">Ingredient</th>
                    <th className="pb-2.5 font-medium">Category</th>
                    <th className="pb-2.5 font-medium">Std Qty</th>
                    <th className="pb-2.5 font-medium">Unit</th>
                    <th className="pb-2.5 font-medium">Scaling Rule</th>
                    <th className="pb-2.5 font-medium">Loss %</th>
                    <th className="pb-2.5 font-medium">Price Basis</th>
                    <th className="pb-2.5 font-medium">Unit Cost</th>
                    <th className="pb-2.5 font-medium">Line Cost</th>
                    <th className="pb-2.5 font-medium">Critical</th>
                    <th className="pb-2.5 text-right font-medium">Remove</th>
                  </tr>
                </thead>
                <tbody>
                  {ingredients.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-8 text-center text-slate-400">
                        No ingredients added yet. Pick ingredients from the Catalogue above.
                      </td>
                    </tr>
                  ) : (
                    ingredients.map((ing) => {
                      const item = itemsById[ing.itemId];
                      const cat = categories.find((c) => c.id === item?.categoryId);
                      const lineCost = computeIngredientLineCost(ing);
                      return (
                        <tr key={ing.id} className="border-b border-slate-50">
                          <td className="py-2.5 font-medium text-slate-900">
                            {item?.name ?? ing.itemId}
                          </td>
                          <td className="py-2.5 text-slate-500">{cat?.name ?? "—"}</td>
                          <td className="py-2.5">
                            <Input
                              type="number"
                              step="0.01"
                              min="0.01"
                              className="h-7 w-20 text-xs"
                              value={ing.standardQty}
                              onChange={(e) =>
                                updateIngredient(ing.id, {
                                  standardQty: Number(e.target.value) || 0,
                                })
                              }
                            />
                          </td>
                          <td className="py-2.5 text-slate-600">{ing.unit}</td>
                          <td className="py-2.5">
                            <Select
                              value={ing.scalingRule}
                              onValueChange={(v) =>
                                updateIngredient(ing.id, {
                                  scalingRule: v as IngredientScalingRule,
                                })
                              }
                            >
                              <SelectTrigger className="h-7 w-32 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Batch-based">Batch-based</SelectItem>
                                <SelectItem value="Fixed">Fixed</SelectItem>
                                <SelectItem value="Taste-adjusted">Taste-adjusted</SelectItem>
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="py-2.5">
                            <Input
                              type="number"
                              step="0.5"
                              min="0"
                              className="h-7 w-16 text-xs"
                              value={ing.lossPct}
                              onChange={(e) =>
                                updateIngredient(ing.id, {
                                  lossPct: Number(e.target.value) || 0,
                                })
                              }
                            />
                          </td>
                          <td className="py-2.5">
                            <Select
                              value={ing.priceBasis}
                              onValueChange={(v) =>
                                updateIngredient(ing.id, {
                                  priceBasis: v as IngredientPriceBasis,
                                })
                              }
                            >
                              <SelectTrigger className="h-7 w-36 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Item Average Cost">Item Average Cost</SelectItem>
                                <SelectItem value="Exact Brand Cost">Exact Brand Cost</SelectItem>
                                <SelectItem value="Selected Pack Cost">Selected Pack Cost</SelectItem>
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="py-2.5">{formatINR(ing.unitCost)}</td>
                          <td className="py-2.5 font-semibold text-slate-900">
                            {formatINR(lineCost)}
                          </td>
                          <td className="py-2.5">
                            <Switch
                              checked={ing.critical}
                              onCheckedChange={(v) =>
                                updateIngredient(ing.id, { critical: v })
                              }
                            />
                          </td>
                          <td className="py-2.5 text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                setIngredients((prev) =>
                                  prev.filter((x) => x.id !== ing.id)
                                )
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-500" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* C. Other Cost Lines */}
        <TabsContent value="other" className="mt-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Other Operational Cost Lines</CardTitle>
                <CardDescription>Fuel/Gas, Labour minutes & cost, Packaging, and Overheads.</CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="gap-1.5"
                onClick={() =>
                  setOtherCosts((prev) => [
                    ...prev,
                    {
                      id: `oc-${Date.now()}`,
                      label: "Additional Cost",
                      category: "Other",
                      amount: 0,
                    },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" /> Add Cost Line
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {otherCosts.map((c) => (
                <div
                  key={c.id}
                  className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-5 sm:items-end"
                >
                  <div className="space-y-1">
                    <Label className="text-xs">Category</Label>
                    <Select
                      value={c.category}
                      onValueChange={(v) =>
                        setOtherCosts((prev) =>
                          prev.map((x) =>
                            x.id === c.id
                              ? { ...x, category: v as RecipeOtherCost["category"] }
                              : x
                          )
                        )
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Fuel / Gas">Fuel / Gas</SelectItem>
                        <SelectItem value="Labour">Labour</SelectItem>
                        <SelectItem value="Packaging">Packaging</SelectItem>
                        <SelectItem value="Other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Description</Label>
                    <Input
                      className="h-8 text-xs"
                      value={c.label}
                      onChange={(e) =>
                        setOtherCosts((prev) =>
                          prev.map((x) =>
                            x.id === c.id ? { ...x, label: e.target.value } : x
                          )
                        )
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Labour Minutes</Label>
                    <Input
                      type="number"
                      className="h-8 text-xs"
                      disabled={c.category !== "Labour"}
                      value={c.labourMinutes ?? 0}
                      onChange={(e) => {
                        const mins = Number(e.target.value) || 0;
                        setOtherCosts((prev) =>
                          prev.map((x) =>
                            x.id === c.id
                              ? { ...x, labourMinutes: mins, amount: mins * 4 }
                              : x
                          )
                        );
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Amount (₹)</Label>
                    <Input
                      type="number"
                      className="h-8 text-xs"
                      value={c.amount}
                      onChange={(e) =>
                        setOtherCosts((prev) =>
                          prev.map((x) =>
                            x.id === c.id
                              ? { ...x, amount: Number(e.target.value) || 0 }
                              : x
                          )
                        )
                      }
                    />
                  </div>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        setOtherCosts((prev) => prev.filter((x) => x.id !== c.id))
                      }
                    >
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* D. SOP Steps */}
        <TabsContent value="sop" className="mt-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Standard Operating Procedure (SOP)</CardTitle>
                <CardDescription>
                  Define equipment, time, temperature, and critical control points.
                </CardDescription>
              </div>
              <Button type="button" size="sm" onClick={addSopStep} className="gap-1.5">
                <Plus className="h-3.5 w-3.5" /> Add Step
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {sopSteps.map((step, idx) => (
                <div
                  key={step.id}
                  className="rounded-lg border border-slate-200 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <Badge variant="outline">Step {step.stepNumber}</Badge>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={idx === 0}
                        onClick={() => moveSopStep(idx, -1)}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={idx === sopSteps.length - 1}
                        onClick={() => moveSopStep(idx, 1)}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          setSopSteps((prev) =>
                            prev
                              .filter((x) => x.id !== step.id)
                              .map((s, i) => ({ ...s, stepNumber: i + 1 }))
                          )
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-500" />
                      </Button>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-4">
                    <div className="space-y-1 sm:col-span-4">
                      <Label className="text-xs">Instruction</Label>
                      <Input
                        value={step.instruction}
                        placeholder="Detailed kitchen step instruction..."
                        onChange={(e) =>
                          setSopSteps((prev) =>
                            prev.map((x) =>
                              x.id === step.id ? { ...x, instruction: e.target.value } : x
                            )
                          )
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Equipment</Label>
                      <Input
                        value={step.equipment}
                        onChange={(e) =>
                          setSopSteps((prev) =>
                            prev.map((x) =>
                              x.id === step.id ? { ...x, equipment: e.target.value } : x
                            )
                          )
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Time (mins)</Label>
                      <Input
                        type="number"
                        value={step.timeMinutes}
                        onChange={(e) =>
                          setSopSteps((prev) =>
                            prev.map((x) =>
                              x.id === step.id
                                ? { ...x, timeMinutes: Number(e.target.value) || 0 }
                                : x
                            )
                          )
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Target Temp (°C)</Label>
                      <Input
                        type="number"
                        placeholder="Optional"
                        value={step.temperatureC ?? ""}
                        onChange={(e) =>
                          setSopSteps((prev) =>
                            prev.map((x) =>
                              x.id === step.id
                                ? {
                                    ...x,
                                    temperatureC: e.target.value
                                      ? Number(e.target.value)
                                      : undefined,
                                  }
                                : x
                            )
                          )
                        }
                      />
                    </div>
                    <div className="flex items-center gap-2 pt-5">
                      <Switch
                        checked={step.controlPoint}
                        onCheckedChange={(v) =>
                          setSopSteps((prev) =>
                            prev.map((x) =>
                              x.id === step.id ? { ...x, controlPoint: v } : x
                            )
                          )
                        }
                      />
                      <Label className="text-xs">Control Point</Label>
                    </div>
                  </div>

                  {step.controlPoint && (
                    <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label className="text-xs">Control Limit</Label>
                        <Input
                          placeholder="e.g., Core temp >= 75°C"
                          value={step.limitSpec ?? ""}
                          onChange={(e) =>
                            setSopSteps((prev) =>
                              prev.map((x) =>
                                x.id === step.id ? { ...x, limitSpec: e.target.value } : x
                              )
                            )
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Correction Instructions</Label>
                        <Input
                          placeholder="Action if reading falls outside limit..."
                          value={step.correctionInstructions ?? ""}
                          onChange={(e) =>
                            setSopSteps((prev) =>
                              prev.map((x) =>
                                x.id === step.id
                                  ? { ...x, correctionInstructions: e.target.value }
                                  : x
                              )
                            )
                          }
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* E. Quality Specification */}
        <TabsContent value="quality" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Quality & Sensory Specifications</CardTitle>
              <CardDescription>
                Target sensory scores (1–5) and thermal tolerances enforced in R7 Batch Quality Check.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3">
              {(["taste", "salt", "spice", "texture", "colour", "aroma"] as const).map(
                (field) => (
                  <div key={field} className="space-y-1.5">
                    <Label className="text-xs capitalize">{field} (1–5)</Label>
                    <Input
                      type="number"
                      min="1"
                      max="5"
                      value={qualitySpec[field]}
                      onChange={(e) =>
                        setQualitySpec((q) => ({
                          ...q,
                          [field]: Math.min(5, Math.max(1, Number(e.target.value) || 1)),
                        }))
                      }
                    />
                  </div>
                )
              )}
              <div className="space-y-1.5">
                <Label className="text-xs">Expected Weight / Piece or Pack (kg)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={qualitySpec.expectedWeightPerUnit}
                  onChange={(e) =>
                    setQualitySpec((q) => ({
                      ...q,
                      expectedWeightPerUnit: Number(e.target.value) || 0,
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Core Temperature (°C)</Label>
                <Input
                  type="number"
                  value={qualitySpec.coreTempC}
                  onChange={(e) =>
                    setQualitySpec((q) => ({
                      ...q,
                      coreTempC: Number(e.target.value) || 0,
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Dispatch Temperature (°C)</Label>
                <Input
                  type="number"
                  value={qualitySpec.dispatchTempC}
                  onChange={(e) =>
                    setQualitySpec((q) => ({
                      ...q,
                      dispatchTempC: Number(e.target.value) || 0,
                    }))
                  }
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
