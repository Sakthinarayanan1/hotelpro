"use client";

import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { Lightbulb, Check, X, CheckCheck } from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";

export default function SuggestedPage() {
  const {
    suggestedItems,
    acceptSuggested,
    skipSuggested,
    bulkAcceptSuggested,
    bulkSkipSuggested,
  } = useCatalogueStore();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<"all" | "pending" | "accepted" | "skipped">("pending");

  const filtered = useMemo(() => {
    if (filter === "all") return suggestedItems;
    return suggestedItems.filter((i) => i.status === filter);
  }, [suggestedItems, filter]);

  const pendingCount = suggestedItems.filter((i) => i.status === "pending").length;

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    const pendingIds = filtered.filter((i) => i.status === "pending").map((i) => i.id);
    if (selected.size === pendingIds.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(pendingIds));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Suggested Additions</h1>
          <p className="text-sm text-slate-500">
            {pendingCount} items waiting for review from system suggestions.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={selected.size === 0}
            onClick={() => {
              bulkSkipSuggested(Array.from(selected));
              setSelected(new Set());
            }}
            className="gap-1"
          >
            <X className="h-3.5 w-3.5" /> Skip selected
          </Button>
          <Button
            size="sm"
            disabled={selected.size === 0}
            onClick={() => {
              bulkAcceptSuggested(Array.from(selected));
              setSelected(new Set());
            }}
            className="gap-1"
          >
            <CheckCheck className="h-3.5 w-3.5" /> Accept selected
          </Button>
        </div>
      </div>

      <div className="flex gap-2">
        {(["pending", "accepted", "skipped", "all"] as const).map((f) => (
          <Button
            key={f}
            variant={filter === f ? "default" : "outline"}
            size="sm"
            onClick={() => setFilter(f)}
            className="capitalize"
          >
            {f}
            {f !== "all" && (
              <span className="ml-1.5 text-xs opacity-70">
                ({suggestedItems.filter((i) => i.status === f).length})
              </span>
            )}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center gap-3">
            <Checkbox
              checked={
                filtered.filter((i) => i.status === "pending").length > 0 &&
                selected.size === filtered.filter((i) => i.status === "pending").length
              }
              onCheckedChange={toggleAll}
            />
            <CardTitle className="text-base">
              {filtered.length} items
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="divide-y divide-slate-50">
            {filtered.map((item) => (
              <motion.div
                key={item.id}
                layout
                className="flex items-center gap-4 px-6 py-3 hover:bg-slate-50/50"
              >
                {item.status === "pending" ? (
                  <Checkbox
                    checked={selected.has(item.id)}
                    onCheckedChange={() => toggleSelect(item.id)}
                  />
                ) : (
                  <div className="w-4" />
                )}
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 shrink-0">
                  <Lightbulb className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-slate-900 truncate">{item.name}</p>
                  <p className="text-xs text-slate-500">
                    {item.suggestedCategory} / {item.suggestedSubCategory} · {item.reason}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {item.status === "pending" ? (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 gap-1 text-slate-500"
                        onClick={() => skipSuggested(item.id)}
                      >
                        <X className="h-3.5 w-3.5" /> Skip
                      </Button>
                      <Button
                        size="sm"
                        className="h-8 gap-1"
                        onClick={() => acceptSuggested(item.id)}
                      >
                        <Check className="h-3.5 w-3.5" /> Accept
                      </Button>
                    </>
                  ) : (
                    <Badge variant={item.status === "accepted" ? "success" : "secondary"}>
                      {item.status}
                    </Badge>
                  )}
                </div>
              </motion.div>
            ))}
            {filtered.length === 0 && (
              <p className="py-12 text-center text-sm text-slate-400">No items in this filter</p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
