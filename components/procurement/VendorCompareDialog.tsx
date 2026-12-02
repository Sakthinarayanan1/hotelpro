"use client";

import { useMemo } from "react";
import { Building2, Check, History, Star } from "lucide-react";
import type { ReplenishmentRequest, ReplenishmentRequestItem } from "@/types";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useProcurementStore } from "@/store/useProcurementStore";
import { formatINR } from "@/lib/procurement-utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface VendorCompareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  request: ReplenishmentRequest;
  requestItem: ReplenishmentRequestItem | null;
  onSelect: (vendorId: string) => void;
}

/**
 * Side-by-side vendor comparison for one requested product. Uses the existing
 * vendor master, mapped price list and purchase-order history — all sample data.
 */
export function VendorCompareDialog({
  open,
  onOpenChange,
  request,
  requestItem,
  onSelect,
}: VendorCompareDialogProps) {
  const vendors = useProcurementStore((s) => s.vendors);
  const vendorPrices = useProcurementStore((s) => s.vendorPrices);
  const purchaseOrders = useProcurementStore((s) => s.purchaseOrders);
  const itemsById = useCatalogueStore((s) => s.itemsById);

  const item = requestItem ? itemsById[requestItem.itemId] : undefined;
  const pack = item?.packs.find((p) => p.id === requestItem?.packId) ?? item?.packs[0];

  const rows = useMemo(() => {
    if (!requestItem) return [];
    return vendors
      .filter((v) => v.active)
      .map((vendor) => {
        const mapped = vendorPrices.filter((vp) => vp.vendorId === vendor.id);
        const mappedPrice = vendorPrices.find(
          (vp) =>
            vp.vendorId === vendor.id &&
            vp.itemId === requestItem.itemId &&
            (!pack || vp.packId === pack.id)
        );
        const itemOrders = purchaseOrders
          .filter(
            (po) =>
              po.vendorId === vendor.id &&
              po.items.some((li) => li.itemId === requestItem.itemId)
          )
          .sort((a, b) => b.orderDate.localeCompare(a.orderDate));
        const latestLine = itemOrders[0]?.items.find(
          (li) => li.itemId === requestItem.itemId
        );
        return {
          vendor,
          catalogueCount: mapped.length,
          lastPrice: latestLine?.unitPrice ?? mappedPrice?.unitPrice,
          orderCount: itemOrders.length,
          lastOrderDate: itemOrders[0]?.orderDate,
          isMapped: Boolean(mappedPrice),
        };
      })
      .sort((a, b) => {
        if (a.isMapped !== b.isMapped) return a.isMapped ? -1 : 1;
        if (a.lastPrice && b.lastPrice) return a.lastPrice - b.lastPrice;
        if (a.lastPrice) return -1;
        if (b.lastPrice) return 1;
        return a.vendor.name.localeCompare(b.vendor.name);
      });
  }, [vendors, vendorPrices, purchaseOrders, requestItem, pack]);

  if (!requestItem) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            <Building2 className="h-4 w-4 text-primary" />
            Compare Vendors · {item?.name ?? requestItem.itemId}
          </DialogTitle>
          <DialogDescription>
            {request.code} · {request.store} · last prices and purchase history
            are sample data from this prototype.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[60vh] overflow-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Vendor</th>
                <th className="pb-3 font-medium">Contact</th>
                <th className="pb-3 text-right font-medium">Catalogue Items</th>
                <th className="pb-3 text-right font-medium">Last Price</th>
                <th className="pb-3 font-medium">Previous Purchases</th>
                <th className="pb-3 font-medium">Payment Terms</th>
                <th className="pb-3 text-right font-medium">Select</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ vendor, catalogueCount, lastPrice, orderCount, lastOrderDate, isMapped }) => {
                const selected = requestItem.assignedVendorId === vendor.id;
                return (
                  <tr
                    key={vendor.id}
                    className={
                      selected
                        ? "border-b border-slate-50 bg-primary/5"
                        : "border-b border-slate-50"
                    }
                  >
                    <td className="py-3 pr-3">
                      <p className="flex items-center gap-1.5 font-medium text-slate-900">
                        {vendor.name}
                        {selected && (
                          <Badge className="border-transparent bg-primary/10 text-primary">
                            Selected
                          </Badge>
                        )}
                      </p>
                      <p className="flex items-center gap-1 text-xs text-slate-500">
                        {vendor.code}
                        {vendor.rating ? (
                          <span className="inline-flex items-center gap-0.5">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                            {vendor.rating.toFixed(1)}
                          </span>
                        ) : null}
                      </p>
                    </td>
                    <td className="py-3 pr-3 text-xs text-slate-600">
                      <p>{vendor.contactPerson}</p>
                      <p>{vendor.phone}</p>
                      <p className="truncate text-slate-400">{vendor.email}</p>
                    </td>
                    <td className="py-3 text-right text-slate-700">
                      {catalogueCount}
                    </td>
                    <td className="py-3 text-right">
                      {lastPrice ? (
                        <>
                          <p className="font-semibold text-slate-900">
                            {formatINR(lastPrice)}
                          </p>
                          <p className="text-[10px] text-slate-400">per pack</p>
                        </>
                      ) : (
                        <span className="text-xs text-slate-400">No price mapped</span>
                      )}
                    </td>
                    <td className="py-3 text-slate-600">
                      {orderCount > 0 ? (
                        <span className="inline-flex items-center gap-1 text-xs">
                          <History className="h-3.5 w-3.5 text-slate-400" />
                          {orderCount} order{orderCount === 1 ? "" : "s"}
                          {lastOrderDate ? ` · ${lastOrderDate}` : ""}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">No previous orders</span>
                      )}
                    </td>
                    <td className="py-3 text-xs text-slate-600">
                      {vendor.paymentTerms}
                    </td>
                    <td className="py-3 text-right">
                      <Button
                        size="sm"
                        variant={selected ? "secondary" : "outline"}
                        className="gap-1.5"
                        disabled={requestItem.status === "Rejected"}
                        onClick={() => {
                          onSelect(vendor.id);
                          onOpenChange(false);
                        }}
                      >
                        {selected ? (
                          <>
                            <Check className="h-3.5 w-3.5" /> Selected
                          </>
                        ) : (
                          "Select"
                        )}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="text-xs text-slate-500">
          Prices are the last mapped or purchased pack prices. Availability and
          live quotations are not simulated — this is a frontend prototype.
        </p>
      </DialogContent>
    </Dialog>
  );
}
