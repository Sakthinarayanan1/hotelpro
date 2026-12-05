"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  initialDemandCalendarEvents,
  initialSalesRecords,
} from "@/lib/sales-mock-data";
import { round2 } from "@/lib/procurement-utils";
import type {
  DemandCalendarEvent,
  ForecastDecision,
  MealPeriod,
  SalesEntrySource,
  SalesRecord,
} from "@/types/sales";

export const SALES_STORAGE_KEY = "hotelpro-sales-intelligence:v1";

export interface SalesActionResult {
  ok: boolean;
  error?: string;
  count?: number;
}

export interface SalesRecordInput {
  date: string;
  outlet: string;
  mealPeriod: MealPeriod;
  itemId: string;
  qty: number;
  unit: string;
  source: SalesEntrySource;
}

interface SalesState {
  records: SalesRecord[];
  events: DemandCalendarEvent[];
  decisions: ForecastDecision[];

  upsertSalesRecord: (input: SalesRecordInput) => SalesActionResult;
  addSalesRecords: (rows: SalesRecordInput[]) => SalesActionResult;
  upsertCalendarEvent: (
    input: Omit<DemandCalendarEvent, "id" | "createdAt">
  ) => SalesActionResult;
  deleteCalendarEvent: (id: string) => void;
  saveForecastDecision: (input: {
    date: string;
    outlet: string;
    mealPeriod: MealPeriod;
    itemId: string;
    approvedQty: number;
    adjustmentReason: string;
    actor: string;
  }) => SalesActionResult;
  clearForecastDecisions: (date: string, mealPeriod?: MealPeriod) => void;
  resetSalesDemo: () => void;
}

function validateRecord(row: SalesRecordInput): string | null {
  if (!row.date) return "Sales date is required.";
  if (!row.outlet) return "Outlet is required.";
  if (!row.itemId) return "Menu item is required.";
  if (!(row.qty > 0)) return "Sales quantity must be greater than zero.";
  if (!row.unit) return "Unit is required.";
  return null;
}

export const useSalesStore = create<SalesState>()(
  persist(
    (set, get) => ({
      records: initialSalesRecords,
      events: initialDemandCalendarEvents,
      decisions: [],

      upsertSalesRecord: (input) => {
        const error = validateRecord(input);
        if (error) return { ok: false, error };
        const qty = round2(input.qty);
        const existing = get().records.find(
          (r) =>
            r.date === input.date &&
            r.outlet === input.outlet &&
            r.mealPeriod === input.mealPeriod &&
            r.itemId === input.itemId
        );
        if (existing) {
          set((s) => ({
            records: s.records.map((r) =>
              r.id === existing.id
                ? { ...r, qty, unit: input.unit, source: input.source }
                : r
            ),
          }));
          return { ok: true, count: 1 };
        }
        const record: SalesRecord = {
          ...input,
          qty,
          id: `sale-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          createdAt: new Date().toISOString(),
        };
        set((s) => ({ records: [record, ...s.records] }));
        return { ok: true, count: 1 };
      },

      addSalesRecords: (rows) => {
        if (rows.length === 0) return { ok: false, error: "No sales rows supplied." };
        for (const row of rows) {
          const error = validateRecord(row);
          if (error) return { ok: false, error };
        }
        const now = new Date().toISOString();
        set((s) => {
          const next = [...s.records];
          for (const row of rows) {
            const existingIndex = next.findIndex(
              (r) =>
                r.date === row.date &&
                r.outlet === row.outlet &&
                r.mealPeriod === row.mealPeriod &&
                r.itemId === row.itemId
            );
            if (existingIndex >= 0) {
              next[existingIndex] = {
                ...next[existingIndex],
                qty: round2(row.qty),
                unit: row.unit,
                source: row.source,
              };
            } else {
              next.push({
                ...row,
                qty: round2(row.qty),
                id: `sale-${Date.now()}-${next.length}-${Math.random()
                  .toString(36)
                  .slice(2, 6)}`,
                createdAt: now,
              });
            }
          }
          return { records: next };
        });
        return { ok: true, count: rows.length };
      },

      upsertCalendarEvent: (input) => {
        if (!input.date) return { ok: false, error: "Event date is required." };
        if (!input.name.trim()) return { ok: false, error: "Event name is required." };
        if (input.impactPct < -80 || input.impactPct > 80) {
          return { ok: false, error: "Impact must be between -80% and +80%." };
        }
        const existing = get().events.find(
          (e) =>
            e.date === input.date &&
            e.name.trim().toLowerCase() === input.name.trim().toLowerCase() &&
            e.outlets.join("|") === input.outlets.join("|")
        );
        if (existing) {
          set((s) => ({
            events: s.events.map((e) =>
              e.id === existing.id
                ? {
                    ...e,
                    ...input,
                    name: input.name.trim(),
                    source: input.source.trim() || "Admin demand calendar",
                  }
                : e
            ),
          }));
          return { ok: true };
        }
        const event: DemandCalendarEvent = {
          ...input,
          name: input.name.trim(),
          source: input.source.trim() || "Admin demand calendar",
          id: `cal-${Date.now()}`,
          createdAt: new Date().toISOString(),
        };
        set((s) => ({ events: [...s.events, event] }));
        return { ok: true };
      },

      deleteCalendarEvent: (id) => {
        set((s) => ({ events: s.events.filter((e) => e.id !== id) }));
      },

      saveForecastDecision: (input) => {
        if (!(input.approvedQty >= 0)) {
          return { ok: false, error: "Approved quantity cannot be negative." };
        }
        const existing = get().decisions.find(
          (d) =>
            d.date === input.date &&
            d.outlet === input.outlet &&
            d.mealPeriod === input.mealPeriod &&
            d.itemId === input.itemId
        );
        if (existing) {
          set((s) => ({
            decisions: s.decisions.map((d) =>
              d.id === existing.id
                ? {
                    ...d,
                    approvedQty: round2(input.approvedQty),
                    adjustmentReason: input.adjustmentReason.trim(),
                    decidedBy: input.actor,
                    decidedAt: new Date().toISOString(),
                  }
                : d
            ),
          }));
          return { ok: true };
        }
        const decision: ForecastDecision = {
          id: `fdec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date: input.date,
          outlet: input.outlet,
          mealPeriod: input.mealPeriod,
          itemId: input.itemId,
          approvedQty: round2(input.approvedQty),
          adjustmentReason: input.adjustmentReason.trim(),
          decidedBy: input.actor,
          decidedAt: new Date().toISOString(),
        };
        set((s) => ({ decisions: [decision, ...s.decisions] }));
        return { ok: true };
      },

      clearForecastDecisions: (date, mealPeriod) => {
        set((s) => ({
          decisions: s.decisions.filter(
            (d) =>
              d.date !== date ||
              (mealPeriod !== undefined && d.mealPeriod !== mealPeriod)
          ),
        }));
      },

      resetSalesDemo: () => {
        set({
          records: initialSalesRecords,
          events: initialDemandCalendarEvents,
          decisions: [],
        });
      },
    }),
    {
      name: SALES_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      version: 1,
    }
  )
);
