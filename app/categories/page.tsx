"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  Plus,
  Eye,
  EyeOff,
  GripVertical,
  Pencil,
  Check,
  X,
} from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PurchaseType } from "@/types";
import { canPerform } from "@/lib/permissions";

export default function CategoriesPage() {
  const { categories, updateCategory, toggleCategoryHidden, addCategory, role } =
    useCatalogueStore();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [selectedCatId, setSelectedCatId] = useState(categories[0]?.id ?? "");
  const [newCatName, setNewCatName] = useState("");
  const [newSubName, setNewSubName] = useState("");

  const selectedCat = categories.find((c) => c.id === selectedCatId);

  const startEdit = (id: string, name: string) => {
    setEditingId(id);
    setEditName(name);
  };

  const saveEdit = (id: string) => {
    updateCategory(id, { name: editName });
    setEditingId(null);
  };

  const handleAddCategory = () => {
    if (!newCatName.trim()) return;
    addCategory({
      id: `cat-${Date.now()}`,
      name: newCatName.trim(),
      order: categories.length + 1,
      hidden: false,
      purchaseType: "Local",
      reorderLevel: 20,
      subCategories: [],
    });
    setNewCatName("");
  };

  const handleAddSub = () => {
    if (!newSubName.trim() || !selectedCat) return;
    updateCategory(selectedCat.id, {
      subCategories: [
        ...selectedCat.subCategories,
        {
          id: `sub-${Date.now()}`,
          name: newSubName.trim(),
          categoryId: selectedCat.id,
          order: selectedCat.subCategories.length + 1,
          hidden: false,
        },
      ],
    });
    setNewSubName("");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Categories & Sub-categories</h1>
        <p className="text-sm text-slate-500">
          Manage master categories, purchase types, and reorder levels.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Categories list */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Categories ({categories.length})</CardTitle>
            {canPerform(role, "catalogue.manageCategories") && (
              <div className="flex gap-2">
                <Input
                  placeholder="New category..."
                  className="h-8 w-40"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAddCategory()}
                />
                <Button size="sm" onClick={handleAddCategory} className="h-8 gap-1">
                  <Plus className="h-3.5 w-3.5" /> Add
                </Button>
              </div>
            )}
          </CardHeader>
          <CardContent className="space-y-1 max-h-[60vh] overflow-y-auto">
            {categories
              .sort((a, b) => a.order - b.order)
              .map((cat) => (
                <motion.div
                  key={cat.id}
                  layout
                  className={`flex items-center gap-2 rounded-lg px-3 py-2.5 transition-colors cursor-pointer ${
                    selectedCatId === cat.id
                      ? "bg-primary/10 border border-primary/20"
                      : "hover:bg-slate-50 border border-transparent"
                  } ${cat.hidden ? "opacity-50" : ""}`}
                  onClick={() => setSelectedCatId(cat.id)}
                >
                  <GripVertical className="h-4 w-4 text-slate-300 shrink-0" />
                  {editingId === cat.id ? (
                    <div className="flex flex-1 items-center gap-1">
                      <Input
                        className="h-7"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                      />
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={(e) => { e.stopPropagation(); saveEdit(cat.id); }}>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={(e) => { e.stopPropagation(); setEditingId(null); }}>
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <>
                      <span className="flex-1 text-sm font-medium text-slate-800 truncate">
                        {cat.name}
                      </span>
                      <Badge variant="secondary" className="text-[10px]">
                        {cat.subCategories.length} subs
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        {cat.purchaseType}
                      </Badge>
                      {canPerform(role, "catalogue.manageCategories") && (
                        <>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={(e) => {
                              e.stopPropagation();
                              startEdit(cat.id, cat.name);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleCategoryHidden(cat.id);
                            }}
                          >
                            {cat.hidden ? (
                              <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        </>
                      )}
                    </>
                  )}
                </motion.div>
              ))}
          </CardContent>
        </Card>

        {/* Sub-categories + settings */}
        <div className="space-y-4">
          {selectedCat && (
            <>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">{selectedCat.name} Settings</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-600">Purchase Type</label>
                    <Select
                      value={selectedCat.purchaseType}
                      onValueChange={(v) =>
                        updateCategory(selectedCat.id, { purchaseType: v as PurchaseType })
                      }
                      disabled={!canPerform(role, "catalogue.manageCategories")}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Local">Local</SelectItem>
                        <SelectItem value="Import">Import</SelectItem>
                        <SelectItem value="Contract">Contract</SelectItem>
                        <SelectItem value="Internal">Internal</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-600">Reorder Level</label>
                    <Input
                      type="number"
                      value={selectedCat.reorderLevel}
                      onChange={(e) =>
                        updateCategory(selectedCat.id, {
                          reorderLevel: Number(e.target.value),
                        })
                      }
                      disabled={!canPerform(role, "catalogue.manageCategories")}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="text-base">
                    Sub-categories ({selectedCat.subCategories.length})
                  </CardTitle>
                  {canPerform(role, "catalogue.manageCategories") && (
                    <div className="flex gap-2">
                      <Input
                        placeholder="New sub-category..."
                        className="h-8 w-40"
                        value={newSubName}
                        onChange={(e) => setNewSubName(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handleAddSub()}
                      />
                      <Button size="sm" onClick={handleAddSub} className="h-8 gap-1">
                        <Plus className="h-3.5 w-3.5" /> Add
                      </Button>
                    </div>
                  )}
                </CardHeader>
                <CardContent className="space-y-1">
                  {selectedCat.subCategories
                    .sort((a, b) => a.order - b.order)
                    .map((sub) => (
                      <div
                        key={sub.id}
                        className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${
                          sub.hidden ? "opacity-50" : ""
                        }`}
                      >
                        <GripVertical className="h-4 w-4 text-slate-300" />
                        <span className="flex-1 font-medium text-slate-700">{sub.name}</span>
                      </div>
                    ))}
                  {selectedCat.subCategories.length === 0 && (
                    <p className="py-6 text-center text-sm text-slate-400">
                      No sub-categories yet
                    </p>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
