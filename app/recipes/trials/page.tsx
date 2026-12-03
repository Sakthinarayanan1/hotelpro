"use client";

import { useMemo, useState } from "react";
import {
  FlaskConical,
  CheckCircle2,
  XCircle,
  Award,
  Plus,
} from "lucide-react";
import { useRecipeStore } from "@/store/useRecipeStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { canPerform } from "@/lib/permissions";
import { formatINR } from "@/lib/procurement-utils";
import {
  canPromoteToApproved,
  countConsecutivePassingFullTrials,
  getActiveVersion,
  recipeStatusBadgeClass,
} from "@/lib/recipe-utils";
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
import type { TrialSize } from "@/types/recipes";

export default function ScaleUpTrialsPage() {
  const role = useCatalogueStore((s) => s.role);
  const {
    recipes,
    trials,
    recordTrial,
    toggleTrialPass,
    promoteVersionToApproved,
  } = useRecipeStore();

  const canApprove = canPerform(role, "recipe.approve");

  const [selectedRecipeId, setSelectedRecipeId] = useState(
    recipes.find((r) => getActiveVersion(r).status === "Trial")?.id ??
      recipes[0]?.id ??
      ""
  );
  const selectedRecipe = recipes.find((r) => r.id === selectedRecipeId);
  const activeVersion = selectedRecipe ? getActiveVersion(selectedRecipe) : undefined;

  const [trialSize, setTrialSize] = useState<TrialSize>("Full-Size Batch");
  const [trialQty, setTrialQty] = useState(String(activeVersion?.outputQty ?? 20));
  const [actualYieldPct, setActualYieldPct] = useState("95");
  const [actualCost, setActualCost] = useState("1850");
  const [timeTaken, setTimeTaken] = useState("45");
  const [qualityScore, setQualityScore] = useState("4.6");
  const [passed, setPassed] = useState(true);
  const [remarks, setRemarks] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const versionTrials = useMemo(
    () =>
      trials
        .filter((t) => t.versionId === activeVersion?.id)
        .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)),
    [trials, activeVersion?.id]
  );

  const streak = activeVersion
    ? countConsecutivePassingFullTrials(trials, activeVersion.id)
    : 0;
  const eligibleToPromote = activeVersion
    ? canPromoteToApproved(trials, activeVersion.id)
    : false;

  const handleRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecipe || !activeVersion) return;
    const res = recordTrial(
      {
        recipeId: selectedRecipe.id,
        versionId: activeVersion.id,
        trialSize,
        trialQty: Number(trialQty) || 1,
        actualYieldPct: Number(actualYieldPct) || 90,
        actualCost: Number(actualCost) || 0,
        timeTakenMinutes: Number(timeTaken) || 30,
        qualityScoreAvg: Number(qualityScore) || 4,
        passed,
        remarks,
      },
      role
    );
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Failed to record trial." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Recorded ${trialSize} trial ${res.code} (${passed ? "PASS" : "FAIL"}).`,
    });
    setRemarks("");
  };

  const handlePromote = () => {
    if (!selectedRecipe || !activeVersion) return;
    const res = promoteVersionToApproved(selectedRecipe.id, activeVersion.id, role);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Promotion blocked." });
      return;
    }
    setFeedback({
      type: "success",
      message: `${selectedRecipe.code} v${activeVersion.versionNumber} promoted to Approved!`,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-2xl font-semibold text-slate-900">
            Scale-Up Trials & Recipe Approval
          </h2>
          <p className="text-sm text-slate-500">
            Promotion Rule: A recipe version can become Approved only after 3 consecutive passing Full-Size Batches.
          </p>
        </div>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Recipe & Version Status Card */}
      <Card>
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <div className="w-full sm:w-80">
              <Label className="mb-1 block text-xs text-slate-500">Select Recipe</Label>
              <Select
                value={selectedRecipeId}
                onValueChange={(id) => {
                  setSelectedRecipeId(id);
                  const r = recipes.find((x) => x.id === id);
                  if (r) setTrialQty(String(getActiveVersion(r).outputQty));
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {recipes.map((r) => {
                    const v = getActiveVersion(r);
                    return (
                      <SelectItem key={r.id} value={r.id}>
                        {r.code} · {r.name} (v{v.versionNumber} · {v.status})
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            {activeVersion && (
              <div className="flex items-center gap-2 pt-4">
                <Badge className={recipeStatusBadgeClass(activeVersion.status)}>
                  {activeVersion.status}
                </Badge>
                <Badge variant={streak >= 3 ? "success" : "warning"}>
                  Full-Size Pass Streak: {streak} / 3
                </Badge>
              </div>
            )}
          </div>

          {activeVersion && activeVersion.status !== "Approved" && (
            <Button
              variant="accent"
              className="gap-2"
              disabled={!canApprove || !eligibleToPromote}
              onClick={handlePromote}
              title={
                eligibleToPromote
                  ? "Promote version to Approved"
                  : "Requires 3 consecutive passing Full-Size Batches"
              }
            >
              <Award className="h-4 w-4" /> Promote to Approved
            </Button>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Record Trial Form */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FlaskConical className="h-4 w-4 text-primary" /> Record New Trial
            </CardTitle>
            <CardDescription>
              Log Small Trial, Pilot Batch, or Full-Size Batch results.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRecord} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Trial Size</Label>
                  <Select
                    value={trialSize}
                    onValueChange={(v) => setTrialSize(v as TrialSize)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Small Trial">Small Trial</SelectItem>
                      <SelectItem value="Pilot Batch">Pilot Batch</SelectItem>
                      <SelectItem value="Full-Size Batch">Full-Size Batch</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">
                    Trial Qty ({activeVersion?.outputUnit})
                  </Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={trialQty}
                    onChange={(e) => setTrialQty(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Actual Yield (%)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={actualYieldPct}
                    onChange={(e) => setActualYieldPct(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Actual Cost (₹)</Label>
                  <Input
                    type="number"
                    step="1"
                    value={actualCost}
                    onChange={(e) => setActualCost(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Time Taken (mins)</Label>
                  <Input
                    type="number"
                    value={timeTaken}
                    onChange={(e) => setTimeTaken(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Quality Score (1–5)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    min="1"
                    max="5"
                    value={qualityScore}
                    onChange={(e) => setQualityScore(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                <Label className="text-sm">Trial Result: {passed ? "PASS" : "FAIL"}</Label>
                <Switch checked={passed} onCheckedChange={setPassed} />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Trial Remarks</Label>
                <Input
                  placeholder="Observations on texture, yield, seasoning..."
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                />
              </div>

              <Button type="submit" className="w-full gap-1.5" disabled={!canApprove}>
                <Plus className="h-4 w-4" /> Record Trial
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Side-by-Side Trial Comparison */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-base">
              Trial Comparison ({versionTrials.length} records)
            </CardTitle>
            <CardDescription>
              Compare yield, cost, duration, and quality scores side by side.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                  <th className="pb-2.5 font-medium">Trial</th>
                  <th className="pb-2.5 font-medium">Size & Qty</th>
                  <th className="pb-2.5 font-medium">Yield (Act / Exp)</th>
                  <th className="pb-2.5 font-medium">Cost</th>
                  <th className="pb-2.5 font-medium">Quality</th>
                  <th className="pb-2.5 font-medium">Status</th>
                  <th className="pb-2.5 text-right font-medium">Toggle</th>
                </tr>
              </thead>
              <tbody>
                {versionTrials.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      No trials recorded for this recipe version yet.
                    </td>
                  </tr>
                ) : (
                  versionTrials.map((t) => (
                    <tr key={t.id} className="border-b border-slate-50">
                      <td className="py-2.5">
                        <p className="font-mono text-xs font-semibold text-primary">
                          {t.trialCode}
                        </p>
                        <p className="text-[11px] text-slate-400">{t.recordedAt.slice(0, 10)}</p>
                      </td>
                      <td className="py-2.5 text-xs">
                        <p className="font-medium text-slate-900">{t.trialSize}</p>
                        <p className="text-slate-500">
                          {t.trialQty} {t.outputUnit} · {t.timeTakenMinutes}m
                        </p>
                      </td>
                      <td className="py-2.5 text-xs">
                        <strong>{t.actualYieldPct}%</strong> / {t.expectedYieldPct}%
                      </td>
                      <td className="py-2.5 font-medium">{formatINR(t.actualCost)}</td>
                      <td className="py-2.5">{t.qualityScoreAvg}/5</td>
                      <td className="py-2.5">
                        <Badge variant={t.passed ? "success" : "destructive"} className="gap-1">
                          {t.passed ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <XCircle className="h-3 w-3" />
                          )}
                          {t.passed ? "Pass" : "Fail"}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!canApprove}
                          onClick={() => toggleTrialPass(t.id)}
                        >
                          Flip
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
