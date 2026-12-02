"use client";

import { useEffect } from "react";
import type {
  PurchaseOrder,
  PurchaseRequest,
  ReorderNotification,
  ReplenishmentRequest,
} from "@/types";
import { useReorderStore } from "@/store/useReorderStore";
import { useProcurementStore } from "@/store/useProcurementStore";

const STORAGE_KEY = "hotelpro:reorder-workflow:v1";
const VERSION = 1;

interface WorkflowSnapshot {
  version: number;
  requests: ReplenishmentRequest[];
  notifications: ReorderNotification[];
  counter: number;
  purchaseRequests: PurchaseRequest[];
  purchaseOrders: PurchaseOrder[];
}

function readSnapshot(): WorkflowSnapshot | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkflowSnapshot;
    if (
      parsed?.version !== VERSION ||
      !Array.isArray(parsed.requests) ||
      !Array.isArray(parsed.notifications) ||
      !Array.isArray(parsed.purchaseRequests) ||
      !Array.isArray(parsed.purchaseOrders) ||
      typeof parsed.counter !== "number"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeSnapshot() {
  try {
    const reorder = useReorderStore.getState();
    const procurement = useProcurementStore.getState();
    const requisitionIds = new Set(
      reorder.requests
        .map((r) => r.requisitionId)
        .filter((id): id is string => Boolean(id))
    );
    const poIds = new Set(
      reorder.requests.flatMap((r) => r.purchaseOrderIds ?? [])
    );
    const snapshot: WorkflowSnapshot = {
      version: VERSION,
      requests: reorder.requests,
      notifications: reorder.notifications,
      counter: reorder.counter,
      // Only persist the requisitions and POs created by this workflow so the
      // rest of the prototype keeps its normal seeded state on reload.
      purchaseRequests: procurement.purchaseRequests.filter((r) =>
        requisitionIds.has(r.id)
      ),
      purchaseOrders: procurement.purchaseOrders.filter((po) =>
        poIds.has(po.id)
      ),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Storage can be unavailable (private mode); the in-memory demo still works.
  }
}

/**
 * Restores the reorder workflow from localStorage after hydration and keeps it
 * in sync. Mounted once by the layout shell so the journey survives reloads.
 */
export function useReorderPersistence() {
  useEffect(() => {
    const snapshot = readSnapshot();

    if (snapshot) {
      useReorderStore.setState({
        requests: snapshot.requests,
        notifications: snapshot.notifications,
        counter: snapshot.counter,
      });
      useProcurementStore.setState((state) => ({
        purchaseRequests: [
          ...snapshot.purchaseRequests,
          ...state.purchaseRequests.filter(
            (req) => !snapshot.purchaseRequests.some((saved) => saved.id === req.id)
          ),
        ],
        purchaseOrders: [
          ...snapshot.purchaseOrders,
          ...state.purchaseOrders.filter(
            (po) => !snapshot.purchaseOrders.some((saved) => saved.id === po.id)
          ),
        ],
      }));
    }

    writeSnapshot();

    const unsubscribeReorder = useReorderStore.subscribe(writeSnapshot);
    const unsubscribeProcurement = useProcurementStore.subscribe(writeSnapshot);

    return () => {
      unsubscribeReorder();
      unsubscribeProcurement();
    };
  }, []);
}
