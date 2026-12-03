"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Thermometer,
  CheckCircle2,
  AlertTriangle,
  Wifi,
  WifiOff,
  Play,
  Pause,
  RotateCcw,
  Flame,
} from "lucide-react";
import { useRecipeStore } from "@/store/useRecipeStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { getActiveVersion, getApprovedVersion } from "@/lib/recipe-utils";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function SopViewPage() {
  const params = useParams();
  const router = useRouter();
  const recipeId = String(params.id);

  const { recipes, batches } = useRecipeStore();
  const { itemsById } = useCatalogueStore();

  const recipe = recipes.find((r) => r.id === recipeId);
  const version = recipe ? getApprovedVersion(recipe) ?? getActiveVersion(recipe) : undefined;
  const activeBatch = batches.find(
    (b) => b.recipeId === recipeId && (b.status === "In Progress" || b.status === "Ready")
  );

  const [stepIdx, setStepIdx] = useState(0);
  const [checkedPoints, setCheckedPoints] = useState<Record<string, boolean>>({});
  const [temps, setTemps] = useState<Record<string, string>>({});
  const [offlineMode, setOfflineMode] = useState(false);

  // Countdown timer state
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);

  const steps = version?.sopSteps ?? [];
  const currentStep = steps[stepIdx];

  useEffect(() => {
    if (currentStep) {
      setSecondsLeft((currentStep.timeMinutes || 5) * 60);
      setTimerRunning(false);
    }
  }, [stepIdx, currentStep?.id]);

  useEffect(() => {
    if (!timerRunning || secondsLeft <= 0) return;
    const t = setInterval(() => {
      setSecondsLeft((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [timerRunning, secondsLeft]);

  if (!recipe || !version) {
    return (
      <div className="py-20 text-center">
        <p className="text-slate-500">Recipe SOP not found.</p>
        <Button variant="outline" className="mt-4" onClick={() => router.back()}>
          Go Back
        </Button>
      </div>
    );
  }

  const enteredTemp = currentStep ? Number(temps[currentStep.id]) : NaN;
  const requiresTemp = Boolean(currentStep?.temperatureC !== undefined);
  const hasValidTemp = !requiresTemp || (!Number.isNaN(enteredTemp) && temps[currentStep.id]?.trim() !== "");
  const isControlChecked = !currentStep?.controlPoint || Boolean(checkedPoints[currentStep.id]);

  // Flag if entered temp deviates by > 5°C from target
  const tempOutOfLimit =
    requiresTemp &&
    hasValidTemp &&
    currentStep?.temperatureC !== undefined &&
    Math.abs(enteredTemp - currentStep.temperatureC) > 5;

  const canAdvance = hasValidTemp && isControlChecked;
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Kitchen Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-2xl font-bold text-slate-900">
                {recipe.name}
              </h2>
              <Badge variant="success">v{version.versionNumber} ({version.status})</Badge>
              <Badge variant="outline">
                Batch: {activeBatch ? `${activeBatch.plannedQty} ${activeBatch.outputUnit}` : `${version.outputQty} ${version.outputUnit}`}
              </Badge>
            </div>
            <p className="text-xs text-slate-500">
              {recipe.code} · Storage: {version.storageInstructions}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={offlineMode ? "destructive" : "outline"}
            size="sm"
            className="gap-1.5"
            onClick={() => setOfflineMode((o) => !o)}
          >
            {offlineMode ? <WifiOff className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
            {offlineMode ? "Offline Mode (Local Cache)" : "Online Sync"}
          </Button>
          {activeBatch && (
            <Link href={`/production/batches/${activeBatch.id}`}>
              <Button size="sm" className="gap-1.5">
                <Flame className="h-4 w-4" /> Open Batch {activeBatch.batchNumber}
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs font-medium text-slate-600">
          <span>
            Step {steps.length > 0 ? stepIdx + 1 : 0} of {steps.length}
          </span>
          <span>
            {steps.length > 0 ? Math.round(((stepIdx + 1) / steps.length) * 100) : 0}% Complete
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-emerald-600 transition-all"
            style={{
              width: `${steps.length > 0 ? ((stepIdx + 1) / steps.length) * 100 : 0}%`,
            }}
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Step Card */}
        <Card className="lg:col-span-8">
          {currentStep ? (
            <CardContent className="space-y-6 p-6 md:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge className="text-sm px-3 py-1">
                  Step {currentStep.stepNumber} · {currentStep.equipment}
                </Badge>
                {currentStep.controlPoint && (
                  <Badge variant="warning" className="text-sm px-3 py-1">
                    Critical Control Point
                  </Badge>
                )}
              </div>

              <p className="font-heading text-2xl leading-relaxed text-slate-900 md:text-3xl">
                {currentStep.instruction}
              </p>

              {/* Timer & Temperature Controls */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                      <Clock className="h-4 w-4" /> Step Timer ({currentStep.timeMinutes}m)
                    </span>
                    <span className="font-mono text-2xl font-bold text-slate-900">
                      {mm}:{ss}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      className="flex-1 gap-1.5"
                      onClick={() => setTimerRunning((r) => !r)}
                    >
                      {timerRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                      {timerRunning ? "Pause" : "Start"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setTimerRunning(false);
                        setSecondsLeft((currentStep.timeMinutes || 5) * 60);
                      }}
                    >
                      <RotateCcw className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                  <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                    <Thermometer className="h-4 w-4" />
                    {requiresTemp
                      ? `Required Temp (Target ${currentStep.temperatureC}°C)`
                      : "Temperature Check (Optional)"}
                  </Label>
                  <Input
                    type="number"
                    placeholder={requiresTemp ? `Enter °C (Target ${currentStep.temperatureC}°C)` : "Optional °C"}
                    className="h-11 text-lg"
                    value={temps[currentStep.id] ?? ""}
                    onChange={(e) =>
                      setTemps((prev) => ({ ...prev, [currentStep.id]: e.target.value }))
                    }
                  />
                </div>
              </div>

              {/* Control Point Verification */}
              {currentStep.controlPoint && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2">
                  <div className="flex items-start gap-3">
                    <Checkbox
                      checked={Boolean(checkedPoints[currentStep.id])}
                      onCheckedChange={(v) =>
                        setCheckedPoints((prev) => ({ ...prev, [currentStep.id]: Boolean(v) }))
                      }
                      className="mt-1 h-5 w-5"
                    />
                    <div>
                      <p className="font-semibold text-amber-950">
                        Control Point Verified {currentStep.limitSpec ? `(${currentStep.limitSpec})` : ""}
                      </p>
                      <p className="text-xs text-amber-800">
                        Control-point steps cannot be skipped until verified.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Corrective Instruction Alert */}
              {tempOutOfLimit && (
                <div className="flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                  <div>
                    <p className="font-semibold">Reading Outside Target Limit!</p>
                    <p className="mt-0.5">
                      {currentStep.correctionInstructions ||
                        "Adjust heat / holding time and re-measure before proceeding."}
                    </p>
                  </div>
                </div>
              )}

              {/* Step Navigation */}
              <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                <Button
                  size="lg"
                  variant="outline"
                  className="gap-2"
                  disabled={stepIdx === 0}
                  onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                >
                  <ChevronLeft className="h-5 w-5" /> Previous
                </Button>

                {stepIdx < steps.length - 1 ? (
                  <Button
                    size="lg"
                    className="gap-2"
                    disabled={!canAdvance}
                    onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
                  >
                    Next Step <ChevronRight className="h-5 w-5" />
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    variant="accent"
                    className="gap-2"
                    disabled={!canAdvance}
                    onClick={() =>
                      router.push(
                        activeBatch
                          ? `/production/batches/${activeBatch.id}`
                          : "/production/batches"
                      )
                    }
                  >
                    <CheckCircle2 className="h-5 w-5" /> Complete SOP & Return to Batch
                  </Button>
                )}
              </div>
            </CardContent>
          ) : (
            <CardContent className="p-8 text-center text-slate-400">
              No SOP steps defined for this recipe.
            </CardContent>
          )}
        </Card>

        {/* Ingredients Sidebar */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-base">Ingredients Checklist</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            {version.ingredients.map((ing) => {
              const item = itemsById[ing.itemId];
              return (
                <div
                  key={ing.id}
                  className={cn(
                    "flex items-center justify-between rounded-lg border p-2.5",
                    ing.critical ? "border-slate-200 bg-white" : "border-slate-100 bg-slate-50"
                  )}
                >
                  <div>
                    <p className="font-medium text-slate-900">{item?.name ?? ing.itemId}</p>
                    <p className="text-xs text-slate-500">{ing.scalingRule}</p>
                  </div>
                  <span className="font-semibold text-slate-900">
                    {ing.standardQty} {ing.unit}
                  </span>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
