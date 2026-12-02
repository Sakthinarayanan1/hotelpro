"use client";

import { useParams, useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { ArrowLeft, Plus, Trash2, Save } from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { canPerform } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ImageUploader } from "@/components/catalogue/ImageUploader";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PurchaseType, PackVariant } from "@/types";

export default function ProductEditorPage() {
  const params = useParams();
  const router = useRouter();
  const { items, categories, updateItem, role } = useCatalogueStore();
  const item = items.find((i) => i.id === params.id);

  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [subCategoryId, setSubCategoryId] = useState("");
  const [baseUnit, setBaseUnit] = useState("");
  const [purchaseType, setPurchaseType] = useState<PurchaseType>("Local");
  const [reorderLevel, setReorderLevel] = useState(0);
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [hidden, setHidden] = useState(false);
  const [packs, setPacks] = useState<PackVariant[]>([]);

  useEffect(() => {
    if (item) {
      setName(item.name);
      setSku(item.sku);
      setCategoryId(item.categoryId);
      setSubCategoryId(item.subCategoryId);
      setBaseUnit(item.baseUnit);
      setPurchaseType(item.purchaseType);
      setReorderLevel(item.reorderLevel);
      setDescription(item.description || "");
      setImageUrl(item.imageUrl);
      setHidden(item.hidden);
      setPacks(item.packs);
    }
  }, [item]);

  if (!canPerform(role, "catalogue.editProduct")) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <p className="text-slate-500">Only Admins can edit products.</p>
        <Button variant="outline" className="mt-4" onClick={() => router.back()}>
          Go back
        </Button>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <p className="text-slate-500">Item not found</p>
        <Button variant="outline" className="mt-4" onClick={() => router.push("/")}>
          Back to catalogue
        </Button>
      </div>
    );
  }

  const selectedCat = categories.find((c) => c.id === categoryId);

  const handleSave = () => {
    updateItem(item.id, {
      name,
      sku,
      categoryId,
      subCategoryId,
      baseUnit,
      purchaseType,
      reorderLevel,
      description,
      imageUrl,
      hidden,
      packs,
    });
    router.push(`/item/${item.id}`);
  };

  const addPack = () => {
    setPacks([
      ...packs,
      {
        id: `pack-${Date.now()}`,
        brand: "",
        packSize: "",
        unit: baseUnit,
        factor: 1,
        lastCost: 0,
        stock: 0,
        percentageShare: 0,
        vendor: "",
      },
    ]);
  };

  const removePack = (id: string) => {
    setPacks(packs.filter((p) => p.id !== id));
  };

  const updatePack = (id: string, field: keyof PackVariant, value: string | number) => {
    setPacks(packs.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1">
          <h1 className="font-heading text-2xl font-semibold">Edit Product</h1>
          <p className="text-sm text-slate-500">{item.sku}</p>
        </div>
        <Button onClick={handleSave} className="gap-2">
          <Save className="h-4 w-4" /> Save changes
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Item Image</CardTitle>
        </CardHeader>
        <CardContent>
          <ImageUploader
            value={imageUrl}
            onChange={setImageUrl}
            itemName={name || item.name}
            hint="Upload a clear photo. Leaving it untouched keeps the current item image."
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Basic Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Product Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>SKU</Label>
              <Input value={sku} onChange={(e) => setSku(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Category</Label>
              <Select value={categoryId} onValueChange={(v) => { setCategoryId(v); setSubCategoryId(""); }}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {categories.filter((c) => !c.hidden).map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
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
                  {selectedCat?.subCategories.filter((s) => !s.hidden).map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>Base Unit</Label>
              <Input value={baseUnit} onChange={(e) => setBaseUnit(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Purchase Type</Label>
              <Select value={purchaseType} onValueChange={(v) => setPurchaseType(v as PurchaseType)}>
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
              <Label>Reorder Level</Label>
              <Input
                type="number"
                value={reorderLevel}
                onChange={(e) => setReorderLevel(Number(e.target.value))}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Description</Label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="flex items-center gap-3">
            <Switch checked={hidden} onCheckedChange={setHidden} />
            <Label>Hide product from catalogue</Label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Pack Sizes</CardTitle>
          <Button variant="outline" size="sm" onClick={addPack} className="gap-1">
            <Plus className="h-3.5 w-3.5" /> Add pack
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {packs.map((pack) => (
            <div key={pack.id} className="grid gap-2 rounded-lg border border-slate-100 p-3 sm:grid-cols-6">
              <Input
                placeholder="Brand"
                value={pack.brand}
                onChange={(e) => updatePack(pack.id, "brand", e.target.value)}
              />
              <Input
                placeholder="Pack size"
                value={pack.packSize}
                onChange={(e) => updatePack(pack.id, "packSize", e.target.value)}
              />
              <Input
                type="number"
                placeholder="Factor"
                value={pack.factor}
                onChange={(e) => updatePack(pack.id, "factor", Number(e.target.value))}
              />
              <Input
                type="number"
                placeholder="Cost"
                value={pack.lastCost}
                onChange={(e) => updatePack(pack.id, "lastCost", Number(e.target.value))}
              />
              <Input
                placeholder="Vendor"
                value={pack.vendor || ""}
                onChange={(e) => updatePack(pack.id, "vendor", e.target.value)}
              />
              <Button variant="ghost" size="icon" onClick={() => removePack(pack.id)}>
                <Trash2 className="h-4 w-4 text-red-500" />
              </Button>
            </div>
          ))}
          {packs.length === 0 && (
            <p className="text-center text-sm text-slate-400 py-4">No pack variants yet</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
