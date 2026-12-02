"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  PackageCheck,
  Building2,
  Phone,
  Mail,
  DollarSign,
  Lock,
  AlertCircle,
} from "lucide-react";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import {
  formatINR,
  requestStatusBadgeClass,
  ROLE_PERMISSIONS,
} from "@/lib/procurement-utils";
import { cn, formatNumber } from "@/lib/utils";
import { RoleAccessGate } from "@/components/procurement/RoleAccessCard";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default function RequestDetailPage() {
  const params = useParams();
  const router = useRouter();
  const requestId = String(params.id);

  const { purchaseRequests, vendors, vendorPrices, submitQuotation } = useProcurementStore();
  const { itemsById, categories, role } = useCatalogueStore();

  const request = purchaseRequests.find((r) => r.id === requestId);
  const item = request ? itemsById[request.itemId] : undefined;
  const pack = item?.packs.find((p) => p.id === request?.packId);
  const category = categories.find((c) => c.id === item?.categoryId);
  const vendor = vendors.find((v) => v.id === request?.vendorId);
  const mappedPrice = vendorPrices.find(
    (vp) =>
      vp.vendorId === request?.vendorId &&
      vp.itemId === request?.itemId &&
      vp.packId === request?.packId
  );

  const [quoteInput, setQuoteInput] = useState<string>(
    request?.quotedUnitPrice
      ? String(request.quotedUnitPrice)
      : mappedPrice
      ? String(mappedPrice.unitPrice)
      : ""
  );
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  if (!request) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <p className="text-slate-500">Purchase request not found.</p>
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => router.push("/procurement/requests")}
        >
          Back to Purchase Requests
        </Button>
      </div>
    );
  }

  const canSubmitQuoteRole = ROLE_PERMISSIONS.canSubmitQuote(role);
  const isPlaced = request.status === "Placed";
  const canSaveQuotation = canSubmitQuoteRole && isPlaced;

  const disabledReason = !canSubmitQuoteRole
    ? `Quotation entry is disabled for ${role.replace("_", " ")}. Only Purchase Manager or Admin can submit quotations.`
    : !isPlaced
    ? `Quotation is locked because request status is "${request.status}". Only requests with "Placed" status can receive quotations.`
    : null;

  const parsedQuote = Number(quoteInput);
  const estimatedTotal =
    Number.isFinite(parsedQuote) && parsedQuote > 0
      ? parsedQuote * request.requestedQty
      : 0;

  const handleSaveQuotation = (e: React.FormEvent) => {
    e.preventDefault();
    const res = submitQuotation(request.id, parsedQuote, role);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Failed to save quotation." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Quotation saved for ${request.code} at ${formatINR(parsedQuote)}/pack. Status updated to Quoted.`,
    });
  };

  const timelineSteps = [
    {
      label: "Placed",
      done: true,
      active: request.status === "Placed",
      meta: `${request.requestedDate} · ${request.createdBy}`,
      icon: Clock,
    },
    {
      label: "Quoted",
      done: request.status === "Quoted" || request.status === "Delivered",
      active: request.status === "Quoted",
      meta: request.quotedAt
        ? `${request.quotedAt.slice(0, 10)} · ${request.quotedBy ?? "Purchase Manager"}`
        : "Awaiting vendor price",
      icon: DollarSign,
    },
    {
      label: "Delivered",
      done: request.status === "Delivered",
      active: request.status === "Delivered",
      meta: request.deliveredAt
        ? `${request.deliveredAt.slice(0, 10)} · ${request.deliveredBy ?? "Store Keeper"}`
        : "Pending goods receipt",
      icon: PackageCheck,
    },
  ];

  return (
    <RoleAccessGate
      screen="P3"
      title="Request Details & Vendor Quotation"
      allowedRolesLabel="Purchase Manager, Store Keeper, Admin, Owner"
    >
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Link href="/procurement/requests">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="font-mono text-2xl font-semibold text-slate-900">
                  {request.code}
                </h2>
                <Badge className={requestStatusBadgeClass(request.status)}>
                  {request.status}
                </Badge>
              </div>
              <p className="text-sm text-slate-500">
                Created on {request.requestedDate} by {request.createdBy}
              </p>
            </div>
          </div>

          {request.status === "Quoted" && ROLE_PERMISSIONS.canReceiveGoods(role) && (
            <Link href="/procurement/receive">
              <Button variant="accent" className="gap-2">
                <PackageCheck className="h-4 w-4" /> Proceed to Receive Goods (P4)
              </Button>
            </Link>
          )}
        </div>

        <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

        {/* Request Timeline */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Request Timeline</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-3">
              {timelineSteps.map((step, idx) => (
                <div
                  key={step.label}
                  className={cn(
                    "relative flex items-start gap-3 rounded-lg border p-4 transition-colors",
                    step.done
                      ? "border-emerald-200 bg-emerald-50/50"
                      : "border-slate-200 bg-slate-50/50"
                  )}
                >
                  <div
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                      step.done
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 text-slate-500"
                    )}
                  >
                    {step.done ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : (
                      <step.icon className="h-4 w-4" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {idx + 1}. {step.label}
                    </p>
                    <p className="text-xs text-slate-500">{step.meta}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Product & Quantity */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Requested Product & Quantity</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-base font-semibold text-slate-900">
                      {item?.name ?? request.itemId}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item?.sku} · {category?.name}
                    </p>
                  </div>
                  {item && (
                    <Link href={`/item/${item.id}`}>
                      <Button variant="outline" size="sm">
                        View in Catalogue
                      </Button>
                    </Link>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-xs text-slate-400">Brand</p>
                    <p className="font-medium text-slate-800">{pack?.brand ?? "—"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Pack Size</p>
                    <p className="font-medium text-slate-800">
                      {pack?.packSize ?? "—"} ({pack?.factor ?? 1}× {item?.baseUnit})
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Requested Packs</p>
                    <p className="font-semibold text-slate-900">
                      {formatNumber(request.requestedQty)} packs
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Total Base Quantity</p>
                    <p className="font-semibold text-slate-900">
                      {formatNumber(request.requestedQty * (pack?.factor ?? 1))}{" "}
                      {item?.baseUnit ?? "units"}
                    </p>
                  </div>
                </div>
              </div>

              {request.notes && (
                <div className="text-sm">
                  <p className="text-xs font-medium text-slate-500">Request Notes</p>
                  <p className="mt-1 text-slate-700">{request.notes}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Vendor Details */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Vendor Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {vendor ? (
                <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-4 space-y-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Building2 className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="font-semibold text-slate-900">{vendor.name}</p>
                        <p className="text-xs text-slate-500">
                          {vendor.code} · {vendor.paymentTerms} · Tolerance ±{vendor.priceTolerancePct}%
                        </p>
                      </div>
                    </div>
                    <Link href={`/procurement/vendors/statements/${vendor.id}`}>
                      <Button variant="ghost" size="sm" className="text-xs">
                        Statement
                      </Button>
                    </Link>
                  </div>

                  <div className="grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
                    <p className="flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      {vendor.phone} ({vendor.contactPerson})
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-slate-400" />
                      {vendor.email}
                    </p>
                  </div>
                  <p className="text-xs text-slate-500">
                    GSTIN: <span className="font-mono text-slate-700">{vendor.gstin}</span>
                  </p>
                </div>
              ) : (
                <p className="text-sm text-slate-500">Vendor details unavailable.</p>
              )}

              {mappedPrice && (
                <div className="rounded-lg border border-blue-100 bg-blue-50/50 p-3 text-xs text-blue-900">
                  Reference Master Price: <strong>{formatINR(mappedPrice.unitPrice)}</strong> / pack (
                  {formatINR(mappedPrice.baseUnitPrice)} / {item?.baseUnit}) · Updated{" "}
                  {mappedPrice.lastQuotedAt}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Quotation Entry */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              Vendor Quotation Entry
              {!canSaveQuotation && <Lock className="h-4 w-4 text-slate-400" />}
            </CardTitle>
            <CardDescription>
              Enter the agreed vendor quoted price per pack. Quoted price must be greater than ₹0.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {disabledReason && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{disabledReason}</span>
              </div>
            )}

            <form onSubmit={handleSaveQuotation} className="grid gap-4 sm:grid-cols-3 sm:items-end">
              <div className="space-y-1.5">
                <Label>Quoted Unit Price (₹ per pack)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="0.00"
                  value={quoteInput}
                  onChange={(e) => setQuoteInput(e.target.value)}
                  disabled={!canSaveQuotation}
                />
              </div>

              <div className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-2.5">
                <p className="text-xs text-slate-500">Total Quoted Order Value</p>
                <p className="text-base font-semibold text-slate-900">
                  {estimatedTotal > 0 ? formatINR(estimatedTotal) : "—"}
                </p>
                {pack && parsedQuote > 0 && (
                  <p className="text-[11px] text-slate-500">
                    {formatINR(parsedQuote / pack.factor)} / {item?.baseUnit}
                  </p>
                )}
              </div>

              <div>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={!canSaveQuotation || !(parsedQuote > 0)}
                >
                  Save Quotation
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </RoleAccessGate>
  );
}
