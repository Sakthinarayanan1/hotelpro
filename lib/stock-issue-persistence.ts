"use client";

import { useEffect } from "react";
import type {
  LedgerEntry,
  StockItem,
  StockRequest,
  StockTransaction,
} from "@/types";
import { useStockIssueStore } from "@/store/useStockIssueStore";
import { useStockStore } from "@/store/useStockStore";

const STORAGE_KEY = "hotelpro:stock-issue-workflow:v1";
const VERSION = 1;

interface StockIssueSnapshot {
  version: number;
  requests: StockRequest[];
  transactions: StockTransaction[];
  requestCounter: number;
  issueCounter: number;
  transferCounter: number;
  directCounter: number;
  stockItems: StockItem[];
  ledger: LedgerEntry[];
}

function readSnapshot(): StockIssueSnapshot | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StockIssueSnapshot;
    if (
      parsed?.version !== VERSION ||
      !Array.isArray(parsed.requests) ||
      !Array.isArray(parsed.transactions) ||
      !Array.isArray(parsed.stockItems) ||
      !Array.isArray(parsed.ledger) ||
      typeof parsed.requestCounter !== "number"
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
    const issue = useStockIssueStore.getState();
    const stock = useStockStore.getState();
    const snapshot: StockIssueSnapshot = {
      version: VERSION,
      requests: issue.requests,
      transactions: issue.transactions,
      requestCounter: issue.requestCounter,
      issueCounter: issue.issueCounter,
      transferCounter: issue.transferCounter,
      directCounter: issue.directCounter,
      stockItems: stock.stockItems,
      ledger: stock.ledger,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Storage can be unavailable; the in-memory prototype still works.
  }
}

/**
 * Restores the S4 stock issue workflow after hydration and keeps it in sync.
 * Stock items and the ledger are persisted too, so an issue/transfer keeps its
 * effect on availability and the stock ledger across reloads.
 */
export function useStockIssuePersistence() {
  useEffect(() => {
    const snapshot = readSnapshot();

    if (snapshot) {
      useStockStore.setState({
        stockItems: snapshot.stockItems,
        ledger: snapshot.ledger,
      });
      useStockIssueStore.setState({
        requests: snapshot.requests,
        transactions: snapshot.transactions,
        requestCounter: snapshot.requestCounter,
        issueCounter: snapshot.issueCounter,
        transferCounter: snapshot.transferCounter,
        directCounter: snapshot.directCounter,
      });
    }

    writeSnapshot();

    const unsubscribeIssue = useStockIssueStore.subscribe(writeSnapshot);
    const unsubscribeStock = useStockStore.subscribe(writeSnapshot);

    return () => {
      unsubscribeIssue();
      unsubscribeStock();
    };
  }, []);
}
