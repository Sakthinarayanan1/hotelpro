"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Search, AlertTriangle, Plus, Check } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { ImageUploader } from "@/components/catalogue/ImageUploader";
import { ItemImage } from "@/components/catalogue/ItemImage";
import { PurchaseType } from "@/types";

export default function AddItemPage() {
  const router = useRouter();
  const { items, categories, addItem } = useCatalogueStore();
  const [step, setStep] = useState<"search" | "create">("search");
  const [query, setQuery] = useState("");
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [subCategoryId, setSubCategoryId] = useState("");
  const [purchaseType, setPurchaseType] = useState<PurchaseType>("Local");
  const [baseUnit, setBaseUnit] = useState("kg");
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);

  const similar = useMemo(() => {
    if (!query || query.length < 2) return [];
    const q = query.toLowerCase();
    return items
      .filter((i) => !i.hidden && i.name.toLowerCase().includes(q))
      .slice(0, 8);
  }, [query, items]);

  const selectedCat = categories.find((c) => c.id === categoryId);

  const handleCreate = () => {
    const newItem = {
      id: `item-${Date.now()}`,
      name: name || query,
      sku: `HP-${String(items.length + 1).padStart(4, "0")}`,
      categoryId,
      subCategoryId,
      description: "",
      imageUrl,
      baseUnit,
      purchaseType,
      stock: 0,
      reorderLevel: 10,
      lastCost: 0,
      avgCost: 0,
      packs: [],
      vendors: [],
      consumptionTrend: Array(12).fill(0),
      hidden: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    addItem(newItem);
    router.push(`/item/${newItem.id}`);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Add Item</h1>
        <p className="text-sm text-slate-500">
          Search first to avoid duplicates, then create if needed.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Search className="h-4 w-4" /> Search existing items
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            placeholder="Type product name..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setName(e.target.value);
              setStep("search");
            }}
            autoFocus
          />

          <AnimatePresence>
            {similar.length > 0 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="space-y-2"
              >
                <div className="flex items-center gap-2 text-amber-600">
                  <AlertTriangle className="h-4 w-4" />
                  <span className="text-sm font-medium">
                    {similar.length} similar item{similar.length !== 1 ? "s" : ""} found
                  </span>
                </div>
                <div className="rounded-lg border border-amber-100 bg-amber-50/50 divide-y divide-amber-100">
                  {similar.map((item) => (
                    <button
                      key={item.id}
                      className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-amber-50 transition-colors"
                      onClick={() => router.push(`/item/${item.id}`)}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <ItemImage
                          src={item.imageUrl}
                          name={item.name}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-800">{item.name}</p>
                          <p className="text-xs text-slate-500">{item.sku}</p>
                        </div>
                      </div>
                      <Badge variant="secondary">{item.stock} {item.baseUnit}</Badge>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {query.length >= 2 && (
            <Button
              className="w-full gap-2"
              onClick={() => setStep("create")}
            >
              <Plus className="h-4 w-4" />
              Create new item &quot;{query}&quot;
            </Button>
          )}
        </CardContent>
      </Card>

      <AnimatePresence>
        {step === "create" && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            <Card>
              <CardHeader>
                <CardTitle className="text-base">New Item Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Product Name</Label>
                  <Input value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <ImageUploader
                  label="Item Image"
                  value={imageUrl}
                  onChange={setImageUrl}
                  itemName={name || query}
                  hint="Shown as the item thumbnail in the catalogue. You can replace it later from Edit Product."
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Category</Label>
                    <Select
                      value={categoryId}
                      onValueChange={(v) => {
                        setCategoryId(v);
                        setSubCategoryId("");
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {categories
                          .filter((c) => !c.hidden)
                          .map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Sub-category</Label>
                    <Select value={subCategoryId} onValueChange={setSubCategoryId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select..." />
                      </SelectTrigger>
                      <SelectContent>
                        {selectedCat?.subCategories
                          .filter((s) => !s.hidden)
                          .map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                              {s.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Purchase Type</Label>
                    <Select
                      value={purchaseType}
                      onValueChange={(v) => setPurchaseType(v as PurchaseType)}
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
                    <Label>Base Unit</Label>
                    <Input value={baseUnit} onChange={(e) => setBaseUnit(e.target.value)} />
                  </div>
                </div>
                <Button
                  className="w-full gap-2"
                  disabled={!name || !categoryId || !subCategoryId}
                  onClick={handleCreate}
                >
                  <Check className="h-4 w-4" /> Create item
                </Button>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
