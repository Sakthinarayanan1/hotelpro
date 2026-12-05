"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarDays,
  ClipboardList,
  Database,
  Plus,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useSalesStore } from "@/store/useSalesStore";
import { useRecipeStore } from "@/store/useRecipeStore";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { canPerform } from "@/lib/permissions";
import { getApprovedVersion } from "@/lib/recipe-utils";
import { confidenceBadgeClass, generateForecastLines } from "@/lib/forecast";
import { DEFAULT_PLAN_DATE, PRODUCTION_OUTLETS } from "@/lib/production-utils";
import { round2 } from "@/lib/procurement-utils";
import { MEAL_PERIODS } from "@/types/sales";
import type { MealPeriod } from "@/types/sales";
import type { DemandEventType } from "@/types/sales";
import { FeedbackBanner, FeedbackState } from "@/components/procurement/FeedbackBanner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const EVENT_TYPES: DemandEventType[] = [
  "Public Holiday",
  "Local Holiday",
  "Festival",
  "Seasonal",
  "Special Local Event",
];

export default function SalesForecastPage() {
  const role = useCatalogueStore((s) => s.role);
  const itemsById = useCatalogueStore((s) => s.itemsById);
  const { recipes, finishedGoods, semiPreparedBatches } = useRecipeStore();
  const {
    records,
    events,
    decisions,
    upsertSalesRecord,
    upsertCalendarEvent,
    deleteCalendarEvent,
  } = useSalesStore();

  const canRecord = canPerform(role, "sales.record");
  const canCalendar = canPerform(role, "forecast.calendar");
  const [date, setDate] = useState(DEFAULT_PLAN_DATE);
  const [mealFilter, setMealFilter] = useState<"All" | MealPeriod>("All");
  const [outletFilter, setOutletFilter] = useState("All");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const approvedRecipes = useMemo(
    () => recipes.filter((r) => getApprovedVersion(r) && r.outputType === "Finished Dish"),
    [recipes]
  );
  const [salesOpen, setSalesOpen] = useState(false);
  const [salesOutlet, setSalesOutlet] = useState("Outlet A");
  const [salesMeal, setSalesMeal] = useState<MealPeriod>("Breakfast");
  const [salesItemId, setSalesItemId] = useState(
    approvedRecipes.find((r) => r.outputType === "Finished Dish")?.outputItemId ?? ""
  );
  const [salesQty, setSalesQty] = useState("100");
  const [salesDate, setSalesDate] = useState(date);
  const [salesSource, setSalesSource] = useState<"Outlet report" | "POS export" | "Manual entry">(
    "Outlet report"
  );

  const [eventOpen, setEventOpen] = useState(false);
  const [eventDate, setEventDate] = useState(date);
  const [eventName, setEventName] = useState("");
  const [eventType, setEventType] = useState<DemandEventType>("Local Holiday");
  const [eventImpact, setEventImpact] = useState("-10");
  const [eventAllOutlets, setEventAllOutlets] = useState(false);
  const [eventOutlets, setEventOutlets] = useState<string[]>(["Outlet A"]);
  const [eventNotes, setEventNotes] = useState("");

  const allForecastLines = useMemo(
    () =>
      MEAL_PERIODS.flatMap((meal) =>
        generateForecastLines({
          records,
          events,
          decisions,
          date,
          mealPeriod: meal,
          recipes,
          itemsById,
          finishedGoods,
          semiPreparedBatches,
          outlets: PRODUCTION_OUTLETS,
        })
      ),
    [
      records,
      events,
      decisions,
      date,
      recipes,
      itemsById,
      finishedGoods,
      semiPreparedBatches,
    ]
  );

  const lines = allForecastLines.filter(
    (line) =>
      (mealFilter === "All" || line.mealPeriod === mealFilter) &&
      (outletFilter === "All" || line.outlet === outletFilter)
  );

  const salesDates = records.map((r) => r.date).sort();
  const sampleRows = records.filter((r) => r.source === "Sample seed").length;
  const upcomingEvents = events
    .filter((e) => e.date >= date)
    .sort((a, b) => a.date.localeCompare(b.date));
  const lowConfidence = allForecastLines.filter((l) => l.confidence === "Low").length;
  const eventAffected = allForecastLines.filter((l) => l.eventImpactPct !== 0).length;
  const salesItem = approvedRecipes.find((r) => r.outputItemId === salesItemId);
  const salesVersion = salesItem ? getApprovedVersion(salesItem) : undefined;

  const handleAddSales = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(salesQty);
    const res = upsertSalesRecord({
      date: salesDate,
      outlet: salesOutlet,
      mealPeriod: salesMeal,
      itemId: salesItemId,
      qty,
      unit: salesVersion?.outputUnit ?? "NOS",
      source: salesSource,
    });
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Could not save sales." });
      return;
    }
    setFeedback({
      type: "success",
      message: `Sales updated for ${salesOutlet} · ${salesItem?.name ?? salesItemId} on ${salesDate}. The forecast now uses this outlet record.`,
    });
    setSalesOpen(false);
  };

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const impact = Number(eventImpact);
    const res = upsertCalendarEvent({
      date: eventDate,
      name: eventName,
      type: eventType,
      outlets: eventAllOutlets ? [] : eventOutlets,
      impactPct: impact,
      source: "Admin demand calendar",
      notes: eventNotes,
    });
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error ?? "Could not save calendar event." });
      return;
    }
    setFeedback({
      type: "success",
      message: `${eventName} saved for ${eventAllOutlets ? "all outlets" : eventOutlets.join(", ")} on ${eventDate}.`,
    });
    setEventOpen(false);
    setEventName("");
    setEventNotes("");
  };

  const toggleEventOutlet = (outlet: string) => {
    setEventOutlets((prev) =>
      prev.includes(outlet) ? prev.filter((o) => o !== outlet) : [...prev, outlet]
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-2xl font-semibold text-slate-900">
            Sales Intelligence & Demand Forecast
          </h2>
          <p className="text-sm text-slate-500">
            Recorded outlet sales → rule-based demand forecast → Admin-approved production plan.
            Forecasts are outlet-specific and meal-specific.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-44"
          />
          <Link
            href="/production/plan"
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-white hover:bg-primary/90"
          >
            <ClipboardList className="h-3.5 w-3.5" /> Open Production Plan
          </Link>
        </div>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {sampleRows > 0 && (
        <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
          <Database className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            No outlet POS/API connection is configured in this workspace. The ledger currently
            contains <strong>{sampleRows.toLocaleString()}</strong> clearly-labelled sample rows
            covering {salesDates[0]} to {salesDates[salesDates.length - 1]}. Add or replace outlet
            sales below; the same forecast engine will use the recorded values.
          </p>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Recorded Sales Rows</p>
            <p className="text-xl font-semibold">{records.length.toLocaleString()}</p>
            <p className="text-[11px] text-slate-500">
              {salesDates[0]} → {salesDates[salesDates.length - 1]}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Forecast Lines</p>
            <p className="text-xl font-semibold">{allForecastLines.length}</p>
            <p className="text-[11px] text-slate-500">Outlet × meal × item for {date}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Calendar-Affected Lines</p>
            <p className="text-xl font-semibold text-indigo-700">{eventAffected}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Low-Confidence Lines</p>
            <p className="text-xl font-semibold text-amber-700">{lowConfidence}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">Upcoming Demand Events</p>
            <p className="text-xl font-semibold">{upcomingEvents.length}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="h-4 w-4 text-primary" /> Forecast Detail · {date}
              </CardTitle>
              <CardDescription>
                Averages use the outlet&apos;s own recorded sales. Weekday, trend and only the
                applicable outlet calendar events are applied.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs"
                value={mealFilter}
                onChange={(e) => setMealFilter(e.target.value as "All" | MealPeriod)}
              >
                <option value="All">All meals</option>
                {MEAL_PERIODS.map((meal) => (
                  <option key={meal} value={meal}>
                    {meal}
                  </option>
                ))}
              </select>
              <select
                className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs"
                value={outletFilter}
                onChange={(e) => setOutletFilter(e.target.value)}
              >
                <option value="All">All outlets</option>
                {PRODUCTION_OUTLETS.map((outlet) => (
                  <option key={outlet} value={outlet}>
                    {outlet}
                  </option>
                ))}
              </select>
              {canRecord && (
                <Button size="sm" variant="outline" className="gap-1" onClick={() => setSalesOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Record Sales
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[1120px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Meal / Outlet</th>
                <th className="pb-3 font-medium">Food Item / Rationale</th>
                <th className="pb-3 font-medium">7d / 30d / 90d Avg</th>
                <th className="pb-3 font-medium">Previous Day</th>
                <th className="pb-3 font-medium">Trend</th>
                <th className="pb-3 font-medium">AI Forecast</th>
                <th className="pb-3 font-medium">Suggested Production</th>
                <th className="pb-3 font-medium">Confidence</th>
                <th className="pb-3 font-medium">Event Impact</th>
              </tr>
            </thead>
            <tbody>
              {lines.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-sm text-slate-400">
                    No sales history for this filter. Record outlet sales to build a forecast.
                  </td>
                </tr>
              ) : (
                lines.map((line) => (
                  <tr key={line.id} className="border-b border-slate-50 align-top">
                    <td className="py-3 text-xs">
                      <p className="font-medium text-slate-900">{line.outlet}</p>
                      <p className="text-slate-500">{line.mealPeriod}</p>
                    </td>
                    <td className="max-w-[300px] py-3">
                      <p className="font-medium text-slate-900">{line.recipeName}</p>
                      <details className="mt-1 text-[11px] text-slate-500">
                        <summary className="cursor-pointer text-primary/80">
                          Reason & confidence
                        </summary>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4">
                          {line.reasons.map((reason) => (
                            <li key={reason}>{reason}</li>
                          ))}
                        </ul>
                      </details>
                    </td>
                    <td className="py-3 text-xs text-slate-700">
                      {line.avg7} / {line.avg30} / {line.avg90} {line.unit}
                    </td>
                    <td className="py-3 text-slate-700">
                      {line.previousDayQty} {line.unit}
                    </td>
                    <td className="py-3">
                      <span
                        className={`flex items-center gap-0.5 text-xs ${
                          line.trendPct > 0
                            ? "text-emerald-700"
                            : line.trendPct < 0
                            ? "text-red-600"
                            : "text-slate-500"
                        }`}
                      >
                        {line.trendPct > 0 ? (
                          <TrendingUp className="h-3 w-3" />
                        ) : line.trendPct < 0 ? (
                          <TrendingDown className="h-3 w-3" />
                        ) : null}
                        {line.trendPct > 0 ? "+" : ""}
                        {line.trendPct}%
                      </span>
                    </td>
                    <td className="py-3 font-semibold">
                      {line.aiForecastQty} {line.unit}
                    </td>
                    <td className="py-3">
                      <p className="font-medium text-primary">
                        {line.suggestedProductionQty} {line.unit}
                      </p>
                      {(line.finishedQty > 0 || line.semiPreparedQty > 0) && (
                        <p className="text-[11px] text-slate-500">
                          stock {line.finishedQty} finished + {line.semiPreparedQty} semi
                        </p>
                      )}
                    </td>
                    <td className="py-3">
                      <Badge className={confidenceBadgeClass(line.confidence)}>
                        {line.confidence} {line.confidenceScore}
                      </Badge>
                      <p className="mt-1 text-[10px] text-slate-500">
                        {line.dataDays} sales days
                      </p>
                    </td>
                    <td className="py-3">
                      {line.eventImpactPct === 0 ? (
                        <span className="text-xs text-slate-400">None</span>
                      ) : (
                        <div>
                          <Badge variant="outline" className="gap-1 text-[10px]">
                            <CalendarDays className="h-3 w-3" />
                            {line.eventImpactPct > 0 ? "+" : ""}
                            {line.eventImpactPct}%
                          </Badge>
                          <p className="mt-1 max-w-[180px] text-[11px] text-slate-500">
                            {line.eventNames.join(", ")}
                          </p>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarDays className="h-4 w-4 text-primary" /> Demand Calendar
              </CardTitle>
              <CardDescription>
                Local holidays, festivals and local events configured by Admin. Only the selected
                outlets receive each impact. These are not externally verified.
              </CardDescription>
            </div>
            {canCalendar && (
              <Button size="sm" variant="outline" className="gap-1" onClick={() => setEventOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Add Event
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="pb-3 font-medium">Date</th>
                <th className="pb-3 font-medium">Event</th>
                <th className="pb-3 font-medium">Type</th>
                <th className="pb-3 font-medium">Applies To</th>
                <th className="pb-3 font-medium">Impact</th>
                <th className="pb-3 font-medium">Source</th>
                <th className="pb-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {events
                .slice()
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((event) => (
                  <tr key={event.id} className="border-b border-slate-50">
                    <td className="py-3 font-mono text-xs">{event.date}</td>
                    <td className="py-3">
                      <p className="font-medium text-slate-900">{event.name}</p>
                      {event.notes && (
                        <p className="max-w-sm text-[11px] text-slate-500">{event.notes}</p>
                      )}
                    </td>
                    <td className="py-3 text-xs">{event.type}</td>
                    <td className="py-3 text-xs">
                      {event.outlets.length === 0 ? "All outlets" : event.outlets.join(", ")}
                    </td>
                    <td
                      className={`py-3 font-semibold ${
                        event.impactPct < 0 ? "text-red-600" : "text-emerald-700"
                      }`}
                    >
                      {event.impactPct > 0 ? "+" : ""}
                      {event.impactPct}%
                    </td>
                    <td className="py-3 text-xs text-slate-500">{event.source}</td>
                    <td className="py-3 text-right">
                      {canCalendar && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            deleteCalendarEvent(event.id);
                            setFeedback({
                              type: "success",
                              message: `${event.name} removed from the demand calendar.`,
                            });
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-500" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <p>
          Forecasts blend recorded sales averages, weekday patterns, recent trend and configured
          calendar impacts. No prediction accuracy is claimed. Sample history is for demonstration
          only; replace it with actual outlet sales before operational use.
        </p>
      </div>

      <Dialog open={salesOpen} onOpenChange={setSalesOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Outlet Sales</DialogTitle>
            <DialogDescription>
              Saving the same date, outlet, meal and item replaces that sales line. History drives
              the next forecast.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddSales} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Outlet</Label>
                <select
                  className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                  value={salesOutlet}
                  onChange={(e) => setSalesOutlet(e.target.value)}
                >
                  {PRODUCTION_OUTLETS.map((outlet) => (
                    <option key={outlet} value={outlet}>
                      {outlet}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Meal</Label>
                <select
                  className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                  value={salesMeal}
                  onChange={(e) => setSalesMeal(e.target.value as MealPeriod)}
                >
                  {MEAL_PERIODS.map((meal) => (
                    <option key={meal} value={meal}>
                      {meal}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Sales Date</Label>
                <Input
                  type="date"
                  value={salesDate}
                  onChange={(e) => setSalesDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Quantity Sold ({salesVersion?.outputUnit ?? "unit"})</Label>
                <Input
                  type="number"
                  min="0.1"
                  step={salesVersion?.outputUnit === "NOS" ? "1" : "0.1"}
                  value={salesQty}
                  onChange={(e) => setSalesQty(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Food Item</Label>
              <select
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                value={salesItemId}
                onChange={(e) => setSalesItemId(e.target.value)}
              >
                {approvedRecipes.map((recipe) => (
                  <option key={recipe.id} value={recipe.outputItemId}>
                    {recipe.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Source</Label>
              <select
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                value={salesSource}
                onChange={(e) =>
                  setSalesSource(e.target.value as "Outlet report" | "POS export" | "Manual entry")
                }
              >
                <option value="Outlet report">Outlet report</option>
                <option value="POS export">POS export</option>
                <option value="Manual entry">Manual entry</option>
              </select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSalesOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Sales</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={eventOpen} onOpenChange={setEventOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Demand Calendar Event</DialogTitle>
            <DialogDescription>
              The impact is applied only to the selected outlets on this date. It does not alter
              recorded sales history.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddEvent} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Date</Label>
                <Input
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Type</Label>
                <select
                  className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value as DemandEventType)}
                >
                  {EVENT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Event Name</Label>
                <Input
                  value={eventName}
                  onChange={(e) => setEventName(e.target.value)}
                  placeholder="e.g. Outlet A temple festival"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Demand Impact %</Label>
                <Input
                  type="number"
                  min="-80"
                  max="80"
                  value={eventImpact}
                  onChange={(e) => setEventImpact(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={eventAllOutlets}
                    onChange={(e) => setEventAllOutlets(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  Apply to all outlets
                </Label>
              </div>
            </div>
            {!eventAllOutlets && (
              <div className="space-y-1.5">
                <Label>Affected Outlets</Label>
                <div className="grid grid-cols-2 gap-2">
                  {PRODUCTION_OUTLETS.map((outlet) => (
                    <label
                      key={outlet}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={eventOutlets.includes(outlet)}
                        onChange={() => toggleEventOutlet(outlet)}
                        className="h-3.5 w-3.5 rounded border-slate-300"
                      />
                      {outlet}
                    </label>
                  ))}
                </div>
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Notes / Source</Label>
              <Input
                value={eventNotes}
                onChange={(e) => setEventNotes(e.target.value)}
                placeholder="Who declared it and why this outlet is affected"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEventOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!eventAllOutlets && eventOutlets.length === 0}
              >
                Save Event
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
