"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Send, Save, Building2, Flag } from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useProcurementStore } from "@/store/useProcurementStore";
import { canViewScreen, formatRoleLabel, ROLE_PERMISSIONS } from "@/lib/procurement-utils";
import {
  CartLine,
  MultiItemCatalogueSelector,
} from "@/components/procurement/MultiItemCatalogueSelector";
import { RoleAccessGate, ReadOnlyRoleNotice } from "@/components/procurement/RoleAccessCard";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RequisitionPriority } from "@/types/procurement";

const DEPARTMENTS = [
  "Main Kitchen",
  "Banquet Kitchen",
  "Bakery & Pastry",
  "Fine Dining",
  "Main Store",
  "F&B Service",
  "Housekeeping",
  "Bar & Lounge",
];

const PRIORITIES: RequisitionPriority[] = ["Low", "Normal", "High", "Urgent"];

export default function NewMultiItemRequisitionPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const role = useCatalogueStore((s) => s.role);
  const itemsById = useCatalogueStore((s) => s.itemsById);
  const { createMultiItemRequest } = useProcurementStore();

  const [department, setDepartment] = useState(
    role === "chef" ? "Main Kitchen" : "Main Store"
  );
  const [priority, setPriority] = useState<RequisitionPriority>("Normal");
  const [notes, setNotes] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);

  // Prefill from Module 3 "Raise Request" (S7 Reorder & Low Stock).
  useEffect(() => {
    const itemId = searchParams.get("itemId");
    if (!itemId) return;
    const item = itemsById[itemId];
    const pack = item?.packs[0];
    if (!item || !pack) return;
    const suggested = Number(searchParams.get("qty") ?? "0");
    const qty =
      suggested > 0 ? Math.max(1, Math.round(suggested / (pack.factor || 1))) : 1;
    setCart((prev) =>
      prev.length > 0
        ? prev
        : [{ itemId, packId: pack.id, qty, remarks: "Reorder suggestion" }]
    );
  }, [searchParams, itemsById]);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const canCreate = ROLE_PERMISSIONS.canCreatePR(role);

  const handleSubmit = (asDraft: boolean) => {
    if (!canCreate) {
      setFeedback({
        type: "error",
        message: "Your current role cannot create purchase requisitions.",
      });
      return;
    }

    const res = createMultiItemRequest(
      {
        department,
        priority,
        notes,
        asDraft,
        items: cart.map((c) => ({
          itemId: c.itemId,
          packId: c.packId,
          requestedQty: c.qty,
          remarks: c.remarks,
        })),
      },
      role
    );

    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Failed to create requisition." });
      return;
    }
    // Store roles are not permitted on the Purchase-only request detail (P3),
    // so they return to their permitted request list instead.
    router.push(
      canViewScreen(role, "P3")
        ? `/procurement/requests/${res.id}`
        : "/procurement/requests"
    );
  };

  return (
    <RoleAccessGate
      screen="P2"
      title="New Purchase Request"
      allowedRolesLabel="Chef, Store Manager, Store Keeper, Purchase Manager, Admin"
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Link href="/procurement/requests">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <h2 className="font-heading text-2xl font-semibold text-slate-900">
                New Multi-Item Purchase Requisition
              </h2>
              <p className="text-sm text-slate-500">
                Add multiple Catalogue products, adjust pack sizes & quantities, and submit to the Purchase Manager.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline">Requester: {formatRoleLabel(role)}</Badge>
            <Badge variant="secondary" className="font-mono">
              Auto ID: REQ_XXXX
            </Badge>
          </div>
        </div>

        {!canCreate && (
          <ReadOnlyRoleNotice message="Only Chef, Store Manager, Store Keeper, Purchase Manager, or Admin can create purchase requisitions." />
        )}

        <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

        {/* Requisition Metadata */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">1. Requisition Details</CardTitle>
            <CardDescription>
              Specify requesting department/store, priority, and general remarks. Vendor selection is handled by the Purchase Manager.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-4">
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5 text-xs">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" /> Department / Store
                </Label>
                <Select value={department} onValueChange={setDepartment}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DEPARTMENTS.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5 text-xs">
                  <Flag className="h-3.5 w-3.5 text-slate-400" /> Priority
                </Label>
                <Select
                  value={priority}
                  onValueChange={(v) => setPriority(v as RequisitionPriority)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITIES.map((p) => (
                      <SelectItem key={p} value={p}>
                        {p}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <Label className="text-xs">Overall Request Remarks / Event Notes</Label>
                <Input
                  placeholder="e.g., Weekend wedding banquet prep, urgent par-level top-up..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Fast Multi-Item Catalogue Selector & Editable Cart */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">2. Select Products & Build Requisition Cart</CardTitle>
            <CardDescription>
              Search instantly, bulk-select from categories, or pick from Smart Suggestions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <MultiItemCatalogueSelector
              cart={cart}
              onChangeCart={setCart}
              mode="requisition"
            />
          </CardContent>
        </Card>

        {/* Submission Footer */}
        <div className="flex flex-col-reverse gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm text-slate-600">
            <strong>{cart.length}</strong> unique product{cart.length !== 1 ? "s" : ""} ·{" "}
            <strong>{cart.reduce((s, c) => s + c.qty, 0)}</strong> total packs in requisition
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/procurement/requests">
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </Link>
            <Button
              type="button"
              variant="secondary"
              className="gap-1.5"
              disabled={!canCreate || cart.length === 0}
              onClick={() => handleSubmit(true)}
            >
              <Save className="h-4 w-4" /> Save as Draft
            </Button>
            <Button
              type="button"
              className="gap-1.5"
              disabled={!canCreate || cart.length === 0}
              onClick={() => handleSubmit(false)}
            >
              <Send className="h-4 w-4" /> Submit to Purchase Manager
            </Button>
          </div>
        </div>
      </div>
    </RoleAccessGate>
  );
}
