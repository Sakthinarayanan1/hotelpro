"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { GitMerge, SkipForward, Eye, ArrowRight } from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatCurrency, formatNumber } from "@/lib/utils";

export default function MergePage() {
  const { mergeCandidates, mergeItems, skipMerge } = useCatalogueStore();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"pending" | "merged" | "skipped" | "all">("pending");

  const filtered =
    filter === "all"
      ? mergeCandidates
      : mergeCandidates.filter((m) => m.status === filter);

  const pendingCount = mergeCandidates.filter((m) => m.status === "pending").length;
  const candidate = mergeCandidates.find((m) => m.id === confirmId);

  const handleMerge = () => {
    if (confirmId) {
      mergeItems(confirmId);
      setConfirmId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Merge Items</h1>
        <p className="text-sm text-slate-500">
          Review potential duplicates and merge them into a single master item.
        </p>
      </div>

      <div className="flex gap-2">
        {(["pending", "merged", "skipped", "all"] as const).map((f) => (
          <Button
            key={f}
            variant={filter === f ? "default" : "outline"}
            size="sm"
            onClick={() => setFilter(f)}
            className="capitalize"
          >
            {f}
            {f === "pending" && (
              <span className="ml-1.5 text-xs opacity-70">({pendingCount})</span>
            )}
          </Button>
        ))}
      </div>

      <div className="space-y-4">
        <AnimatePresence mode="popLayout">
          {filtered.map((m) => (
            <motion.div
              key={m.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98 }}
            >
              <Card className={m.status !== "pending" ? "opacity-70" : ""}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <GitMerge className="h-4 w-4 text-primary" />
                      <CardTitle className="text-base">
                        Similarity {(m.similarity * 100).toFixed(0)}%
                      </CardTitle>
                      <Badge variant="secondary">{m.reason}</Badge>
                    </div>
                    {m.status !== "pending" && (
                      <Badge variant={m.status === "merged" ? "success" : "secondary"}>
                        {m.status}
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4 md:grid-cols-[1fr_auto_1fr]">
                    {/* Item A */}
                    <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-4">
                      <p className="mb-1 text-xs font-medium text-slate-400">Keep (Master)</p>
                      <p className="font-semibold text-slate-900">{m.itemA.name}</p>
                      <p className="text-xs text-slate-500">{m.itemA.sku}</p>
                      <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                        <div>
                          <p className="text-xs text-slate-400">Stock</p>
                          <p>{formatNumber(m.itemA.stock)} {m.itemA.baseUnit}</p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-400">Last cost</p>
                          <p>{formatCurrency(m.itemA.lastCost)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-400">Packs</p>
                          <p>{m.itemA.packs.length}</p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-400">Vendors</p>
                          <p>{m.itemA.vendors.length}</p>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-center">
                      <ArrowRight className="h-5 w-5 text-slate-300" />
                    </div>

                    {/* Item B */}
                    <div className="rounded-lg border border-red-100 bg-red-50/30 p-4">
                      <p className="mb-1 text-xs font-medium text-red-400">Merge & remove</p>
                      <p className="font-semibold text-slate-900">{m.itemB.name}</p>
                      <p className="text-xs text-slate-500">{m.itemB.sku}</p>
                      <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                        <div>
                          <p className="text-xs text-slate-400">Stock</p>
                          <p>{formatNumber(m.itemB.stock)} {m.itemB.baseUnit}</p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-400">Last cost</p>
                          <p>{formatCurrency(m.itemB.lastCost)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-400">Packs</p>
                          <p>{m.itemB.packs.length}</p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-400">Vendors</p>
                          <p>{m.itemB.vendors.length}</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {m.status === "pending" && (
                    <div className="mt-4 flex justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1"
                        onClick={() => skipMerge(m.id)}
                      >
                        <SkipForward className="h-3.5 w-3.5" /> Skip
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1"
                        onClick={() => window.open(`/item/${m.itemA.id}`, "_blank")}
                      >
                        <Eye className="h-3.5 w-3.5" /> Review
                      </Button>
                      <Button
                        size="sm"
                        className="gap-1"
                        onClick={() => setConfirmId(m.id)}
                      >
                        <GitMerge className="h-3.5 w-3.5" /> Merge
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </AnimatePresence>

        {filtered.length === 0 && (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-400">
              No merge candidates in this filter
            </CardContent>
          </Card>
        )}
      </div>

      <Dialog open={!!confirmId} onOpenChange={(open) => !open && setConfirmId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm merge</DialogTitle>
            <DialogDescription>
              This will keep <strong>{candidate?.itemA.name}</strong> and permanently remove{" "}
              <strong>{candidate?.itemB.name}</strong>. Stock and pack data from the removed item
              should be transferred manually if needed. This action cannot be undone in this prototype.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmId(null)}>
              Cancel
            </Button>
            <Button onClick={handleMerge}>Confirm merge</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
