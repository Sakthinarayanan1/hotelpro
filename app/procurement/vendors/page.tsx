"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Plus,
  Pencil,
  Search,
  Tag,
  Trash2,
  BookOpen,
} from "lucide-react";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import {
  formatINR,
  poStatusBadgeClass,
  ROLE_PERMISSIONS,
} from "@/lib/procurement-utils";
import { cn } from "@/lib/utils";
import { RoleAccessGate, ReadOnlyRoleNotice } from "@/components/procurement/RoleAccessCard";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Vendor } from "@/types/procurement";

export default function VendorMasterPage() {
  const {
    vendors,
    vendorPrices,
    purchaseOrders,
    addVendor,
    updateVendor,
    upsertVendorProductPrice,
    removeVendorProductPrice,
  } = useProcurementStore();
  const { items, itemsById, role } = useCatalogueStore();

  const [search, setSearch] = useState("");
  const [selectedVendorId, setSelectedVendorId] = useState<string>(vendors[0]?.id ?? "");
  const [vendorModal, setVendorModal] = useState<"add" | "edit" | null>(null);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);

  // Vendor form fields
  const [vName, setVName] = useState("");
  const [vContact, setVContact] = useState("");
  const [vPhone, setVPhone] = useState("");
  const [vEmail, setVEmail] = useState("");
  const [vAddress, setVAddress] = useState("");
  const [vGstin, setVGstin] = useState("");
  const [vTerms, setVTerms] = useState("Net 30");
  const [vTolerance, setVTolerance] = useState("2");
  const [vActive, setVActive] = useState(true);

  // Product price mapping form
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [mapItemId, setMapItemId] = useState(items[0]?.id ?? "");
  const [mapPackId, setMapPackId] = useState(items[0]?.packs[0]?.id ?? "");
  const [mapUnitPrice, setMapUnitPrice] = useState("");
  const [mapNotes, setMapNotes] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const canManage = ROLE_PERMISSIONS.canManageVendors(role);

  const filteredVendors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vendors.filter(
      (v) =>
        !q ||
        v.name.toLowerCase().includes(q) ||
        v.code.toLowerCase().includes(q) ||
        v.contactPerson.toLowerCase().includes(q)
    );
  }, [vendors, search]);

  const selectedVendor = vendors.find((v) => v.id === selectedVendorId) ?? vendors[0];
  const selectedVendorPrices = useMemo(
    () => vendorPrices.filter((vp) => vp.vendorId === selectedVendor?.id),
    [vendorPrices, selectedVendor]
  );

  const selectedVendorOrders = useMemo(
    () =>
      purchaseOrders
        .filter((po) => po.vendorId === selectedVendor?.id)
        .sort(
          (a, b) =>
            b.orderDate.localeCompare(a.orderDate) ||
            b.poNumber.localeCompare(a.poNumber)
        )
        .slice(0, 6),
    [purchaseOrders, selectedVendor]
  );

  const mapItem = itemsById[mapItemId];

  const openAddVendor = () => {
    setEditingVendor(null);
    setVName("");
    setVContact("");
    setVPhone("");
    setVEmail("");
    setVAddress("");
    setVGstin("");
    setVTerms("Net 30");
    setVTolerance("2"); // Default 2%
    setVActive(true);
    setVendorModal("add");
  };

  const openEditVendor = (v: Vendor) => {
    setEditingVendor(v);
    setVName(v.name);
    setVContact(v.contactPerson);
    setVPhone(v.phone);
    setVEmail(v.email);
    setVAddress(v.address);
    setVGstin(v.gstin);
    setVTerms(v.paymentTerms);
    setVTolerance(String(v.priceTolerancePct));
    setVActive(v.active);
    setVendorModal("edit");
  };

  const handleSaveVendor = (e: React.FormEvent) => {
    e.preventDefault();
    const tol = Number(vTolerance);
    if (vendorModal === "add") {
      const res = addVendor(
        {
          name: vName,
          contactPerson: vContact,
          phone: vPhone,
          email: vEmail,
          address: vAddress,
          gstin: vGstin,
          paymentTerms: vTerms,
          priceTolerancePct: Number.isFinite(tol) ? tol : 2,
          active: vActive,
        },
        role
      );
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error ?? "Could not add vendor." });
        return;
      }
      if (res.id) setSelectedVendorId(res.id);
      setFeedback({ type: "success", message: `Vendor ${res.code} (${vName}) created.` });
    } else if (vendorModal === "edit" && editingVendor) {
      const res = updateVendor(
        editingVendor.id,
        {
          name: vName,
          contactPerson: vContact,
          phone: vPhone,
          email: vEmail,
          address: vAddress,
          gstin: vGstin,
          paymentTerms: vTerms,
          priceTolerancePct: Number.isFinite(tol) ? tol : 2,
          active: vActive,
        },
        role
      );
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error ?? "Could not update vendor." });
        return;
      }
      setFeedback({ type: "success", message: `Vendor ${editingVendor.code} updated.` });
    }
    setVendorModal(null);
  };

  const handleSaveMapping = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVendor) return;
    const res = upsertVendorProductPrice(
      {
        vendorId: selectedVendor.id,
        itemId: mapItemId,
        packId: mapPackId,
        unitPrice: Number(mapUnitPrice),
        notes: mapNotes,
      },
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Failed to save product price." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Mapped ${mapItem?.name} to ${selectedVendor.name} at ${formatINR(Number(mapUnitPrice))}/pack.`,
    });
    setMapModalOpen(false);
    setMapUnitPrice("");
    setMapNotes("");
  };

  return (
    <RoleAccessGate
      screen="P10"
      title="Vendor Master"
      allowedRolesLabel="Admin, Purchase Manager"
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-2xl font-semibold text-slate-900">
              Vendor Master & Product Price Lists
            </h2>
            <p className="text-sm text-slate-500">
              Manage vendor profiles, price tolerances (default 2%), and many-to-many Catalogue product pricing.
            </p>
          </div>
          <Button className="gap-2" disabled={!canManage} onClick={openAddVendor}>
            <Plus className="h-4 w-4" /> Add New Vendor
          </Button>
        </div>

        {!canManage && (
          <ReadOnlyRoleNotice message="Only Admin or Purchase Manager can modify vendors or product prices." />
        )}

        <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Vendor List */}
          <Card className="lg:col-span-5">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Vendors ({filteredVendors.length})</CardTitle>
              <div className="relative pt-2">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/4 text-slate-400" />
                <Input
                  placeholder="Search vendors..."
                  className="pl-9"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </CardHeader>
            <CardContent className="space-y-2 max-h-[560px] overflow-y-auto">
              {filteredVendors.map((v) => {
                const count = vendorPrices.filter((vp) => vp.vendorId === v.id).length;
                const isSelected = selectedVendor?.id === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVendorId(v.id)}
                    className={cn(
                      "w-full rounded-lg border p-3 text-left transition-all",
                      isSelected
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-slate-200 hover:border-slate-300"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-slate-900">{v.name}</p>
                          {!v.active && <Badge variant="secondary">Inactive</Badge>}
                        </div>
                        <p className="text-xs text-slate-500">
                          {v.code} · {v.contactPerson} · {v.phone}
                        </p>
                      </div>
                      <Badge variant="outline" className="text-[10px]">
                        ±{v.priceTolerancePct}% tol.
                      </Badge>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                      <span>{v.paymentTerms}</span>
                      <span>{count} mapped products</span>
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          {/* Selected Vendor Detail + Mapped Products */}
          <Card className="lg:col-span-7">
            {selectedVendor ? (
              <>
                <CardHeader className="border-b border-slate-100">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Building2 className="h-5 w-5" />
                      </div>
                      <div>
                        <CardTitle className="text-lg">{selectedVendor.name}</CardTitle>
                        <CardDescription>
                          {selectedVendor.code} · GSTIN: {selectedVendor.gstin || "—"}
                        </CardDescription>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Link href={`/procurement/vendors/statements/${selectedVendor.id}`}>
                        <Button variant="outline" size="sm" className="gap-1.5">
                          <BookOpen className="h-3.5 w-3.5" /> Statement
                        </Button>
                      </Link>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5"
                        disabled={!canManage}
                        onClick={() => openEditVendor(selectedVendor)}
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-5 pt-5">
                  <div className="grid gap-3 rounded-lg border border-slate-100 bg-slate-50/70 p-3.5 text-xs sm:grid-cols-3">
                    <div>
                      <p className="text-slate-400">Contact</p>
                      <p className="font-medium text-slate-800">{selectedVendor.contactPerson}</p>
                      <p className="text-slate-600">{selectedVendor.phone}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Email & Terms</p>
                      <p className="font-medium text-slate-800">{selectedVendor.email}</p>
                      <p className="text-slate-600">{selectedVendor.paymentTerms}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Price Tolerance</p>
                      <p className="font-semibold text-slate-900">
                        ±{selectedVendor.priceTolerancePct}%
                      </p>
                      <p className="text-slate-600 truncate" title={selectedVendor.address}>
                        {selectedVendor.address}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-heading text-base font-semibold text-slate-900">
                        Mapped Catalogue Products & Prices ({selectedVendorPrices.length})
                      </h3>
                      <p className="text-xs text-slate-500">
                        Many-to-many mapping: each product can also be supplied by other vendors.
                      </p>
                    </div>
                    <Button
                      size="sm"
                      className="gap-1.5"
                      disabled={!canManage}
                      onClick={() => {
                        setMapItemId(items[0]?.id ?? "");
                        setMapPackId(items[0]?.packs[0]?.id ?? "");
                        setMapUnitPrice("");
                        setMapModalOpen(true);
                      }}
                    >
                      <Tag className="h-3.5 w-3.5" /> Map Product Price
                    </Button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                          <th className="pb-2.5 font-medium">Product (SKU)</th>
                          <th className="pb-2.5 font-medium">Brand & Pack</th>
                          <th className="pb-2.5 font-medium">Pack Price</th>
                          <th className="pb-2.5 font-medium">Base Unit Price</th>
                          <th className="pb-2.5 font-medium">Last Quoted</th>
                          <th className="pb-2.5 text-right font-medium">Remove</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedVendorPrices.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-400">
                              No products mapped to this vendor yet.
                            </td>
                          </tr>
                        ) : (
                          selectedVendorPrices.map((vp) => {
                            const item = itemsById[vp.itemId];
                            const pack = item?.packs.find((p) => p.id === vp.packId);
                            return (
                              <tr key={vp.id} className="border-b border-slate-50">
                                <td className="py-2.5">
                                  <p className="font-medium text-slate-900">{item?.name}</p>
                                  <p className="text-xs text-slate-400">{item?.sku}</p>
                                </td>
                                <td className="py-2.5 text-xs text-slate-600">
                                  {pack?.brand} · {pack?.packSize}
                                </td>
                                <td className="py-2.5 font-semibold text-slate-900">
                                  {formatINR(vp.unitPrice)}
                                </td>
                                <td className="py-2.5 text-slate-600">
                                  {formatINR(vp.baseUnitPrice)} / {item?.baseUnit}
                                </td>
                                <td className="py-2.5 text-xs text-slate-500">{vp.lastQuotedAt}</td>
                                <td className="py-2.5 text-right">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    disabled={!canManage}
                                    onClick={() => removeVendorProductPrice(vp.id, role)}
                                  >
                                    <Trash2 className="h-4 w-4 text-slate-400 hover:text-red-600" />
                                  </Button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="space-y-2 border-t border-slate-100 pt-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-heading text-base font-semibold text-slate-900">
                          Purchase History ({selectedVendorOrders.length})
                        </h3>
                        <p className="text-xs text-slate-500">
                          Recent purchase orders placed with this vendor.
                        </p>
                      </div>
                      <Link href="/procurement/orders">
                        <Button variant="ghost" size="sm" className="text-xs">
                          View all POs
                        </Button>
                      </Link>
                    </div>
                    {selectedVendorOrders.length === 0 ? (
                      <p className="rounded-lg border border-slate-100 py-4 text-center text-xs text-slate-400">
                        No purchase orders recorded for this vendor yet.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                              <th className="pb-2 font-medium">PO Number</th>
                              <th className="pb-2 font-medium">Order Date</th>
                              <th className="pb-2 text-right font-medium">Items</th>
                              <th className="pb-2 text-right font-medium">Amount</th>
                              <th className="pb-2 font-medium">Status</th>
                              <th className="pb-2 text-right font-medium"></th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedVendorOrders.map((po) => (
                              <tr key={po.id} className="border-b border-slate-50">
                                <td className="py-2 font-mono text-xs font-semibold text-primary">
                                  <Link
                                    href={`/procurement/orders/${po.id}`}
                                    className="hover:underline"
                                  >
                                    {po.poNumber}
                                  </Link>
                                </td>
                                <td className="py-2 text-xs text-slate-600">
                                  {po.orderDate}
                                </td>
                                <td className="py-2 text-right text-xs text-slate-600">
                                  {po.items.length}
                                </td>
                                <td className="py-2 text-right text-xs font-medium text-slate-800">
                                  {formatINR(po.totalAmount)}
                                </td>
                                <td className="py-2">
                                  <Badge className={poStatusBadgeClass(po.status)}>
                                    {po.status}
                                  </Badge>
                                </td>
                                <td className="py-2 text-right">
                                  <Link href={`/procurement/orders/${po.id}`}>
                                    <Button variant="ghost" size="icon" className="h-7 w-7">
                                      <BookOpen className="h-3.5 w-3.5" />
                                    </Button>
                                  </Link>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </CardContent>
              </>
            ) : (
              <CardContent className="p-8 text-center text-slate-400">
                Select a vendor to view details.
              </CardContent>
            )}
          </Card>
        </div>

        {/* Add/Edit Vendor Dialog */}
        <Dialog open={vendorModal !== null} onOpenChange={(o) => !o && setVendorModal(null)}>
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle>
                {vendorModal === "add" ? "Add New Vendor" : `Edit Vendor · ${editingVendor?.code}`}
              </DialogTitle>
              <DialogDescription>
                Configure vendor contact details and default invoice price tolerance (default 2%).
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSaveVendor} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Vendor Name</Label>
                  <Input value={vName} onChange={(e) => setVName(e.target.value)} required />
                </div>
                <div className="space-y-1">
                  <Label>Contact Person</Label>
                  <Input value={vContact} onChange={(e) => setVContact(e.target.value)} required />
                </div>
                <div className="space-y-1">
                  <Label>Phone</Label>
                  <Input value={vPhone} onChange={(e) => setVPhone(e.target.value)} required />
                </div>
                <div className="space-y-1">
                  <Label>Email</Label>
                  <Input type="email" value={vEmail} onChange={(e) => setVEmail(e.target.value)} required />
                </div>
                <div className="space-y-1">
                  <Label>GSTIN / Tax ID</Label>
                  <Input value={vGstin} onChange={(e) => setVGstin(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Payment Terms</Label>
                  <Input value={vTerms} onChange={(e) => setVTerms(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Price Tolerance (%)</Label>
                  <Input
                    type="number"
                    step="0.5"
                    min="0"
                    value={vTolerance}
                    onChange={(e) => setVTolerance(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-3 pt-5">
                  <Switch checked={vActive} onCheckedChange={setVActive} />
                  <Label>Active Vendor</Label>
                </div>
              </div>
              <div className="space-y-1">
                <Label>Address</Label>
                <Input value={vAddress} onChange={(e) => setVAddress(e.target.value)} />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setVendorModal(null)}>
                  Cancel
                </Button>
                <Button type="submit">
                  {vendorModal === "add" ? "Create Vendor" : "Save Changes"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Map Product Price Dialog */}
        <Dialog open={mapModalOpen} onOpenChange={setMapModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Map Product Price · {selectedVendor?.name}</DialogTitle>
              <DialogDescription>
                Assign a Catalogue product and pack price for this vendor.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSaveMapping} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Catalogue Product</Label>
                <Select
                  value={mapItemId}
                  onValueChange={(id) => {
                    setMapItemId(id);
                    const it = itemsById[id];
                    setMapPackId(it?.packs[0]?.id ?? "");
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {items
                      .filter((i) => !i.hidden)
                      .slice(0, 60)
                      .map((it) => (
                        <SelectItem key={it.id} value={it.id}>
                          {it.name} ({it.sku})
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              {mapItem && (
                <div className="space-y-1.5">
                  <Label>Brand & Pack Size</Label>
                  <Select value={mapPackId} onValueChange={setMapPackId}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {mapItem.packs.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.brand} · {p.packSize} (Factor {p.factor}× {mapItem.baseUnit})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Unit Price (₹ per pack)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="0.00"
                  value={mapUnitPrice}
                  onChange={(e) => setMapUnitPrice(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label>Notes (optional)</Label>
                <Input
                  placeholder="Contract tier or MOQ note..."
                  value={mapNotes}
                  onChange={(e) => setMapNotes(e.target.value)}
                />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setMapModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit">Save Product Price</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </RoleAccessGate>
  );
}
