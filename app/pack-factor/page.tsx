"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Layers, Check, AlertCircle } from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { canPerform } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function PackFactorPage() {
  const { packFactorIssues, resolvePackFactor, role } = useCatalogueStore();
  const [baseUnits, setBaseUnits] = useState<Record<string, string>>({});

  const pending = packFactorIssues.filter((p) => p.status === "pending");
  const resolved = packFactorIssues.filter((p) => p.status === "resolved");

  const handleResolve = (id: string, suggested: string) => {
    const unit = baseUnits[id] || suggested;
    resolvePackFactor(id, unit);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Pack Factor Queue</h1>
        <p className="text-sm text-slate-500">
          Products with mixed units waiting for base unit and pack factor setup.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Pending</p>
              <p className="text-xl font-semibold">{pending.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <Check className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Resolved</p>
              <p className="text-xl font-semibold">{resolved.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Total</p>
              <p className="text-xl font-semibold">{packFactorIssues.length}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Queue</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {packFactorIssues.length === 0 && (
            <p className="py-8 text-center text-sm text-slate-400">No issues in queue</p>
          )}
          {packFactorIssues.map((issue) => (
            <motion.div
              key={issue.id}
              layout
              className={`flex flex-wrap items-center gap-4 rounded-lg border p-4 ${
                issue.status === "resolved"
                  ? "border-emerald-100 bg-emerald-50/30"
                  : "border-slate-100"
              }`}
            >
              <div className="flex-1 min-w-[180px]">
                <p className="font-medium text-slate-900">{issue.itemName}</p>
                <p className="text-xs text-slate-500">ID: {issue.itemId}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400 mb-1">Current units</p>
                <div className="flex flex-wrap gap-1">
                  {issue.currentUnits.map((u) => (
                    <Badge key={u} variant="secondary">
                      {u}
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="w-36">
                <p className="text-xs text-slate-400 mb-1">Base unit</p>
                {issue.status === "pending" &&
                canPerform(role, "catalogue.resolvePackFactor") ? (
                  <Select
                    value={baseUnits[issue.id] || issue.suggestedBaseUnit}
                    onValueChange={(v) =>
                      setBaseUnits((prev) => ({ ...prev, [issue.id]: v }))
                    }
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {issue.currentUnits.map((u) => (
                        <SelectItem key={u} value={u}>
                          {u}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Badge variant="outline">{issue.suggestedBaseUnit}</Badge>
                )}
              </div>
              <div>
                {issue.status === "pending" ? (
                  canPerform(role, "catalogue.resolvePackFactor") ? (
                    <Button
                      size="sm"
                      className="gap-1"
                      onClick={() => handleResolve(issue.id, issue.suggestedBaseUnit)}
                    >
                      <Check className="h-3.5 w-3.5" /> Resolve
                    </Button>
                  ) : (
                    <Badge variant="warning">Pending review</Badge>
                  )
                ) : (
                  <Badge variant="success">Resolved</Badge>
                )}
              </div>
            </motion.div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
