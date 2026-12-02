"use client";

import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";
import {
  Category,
  Item,
  SuggestedItem,
  MergeCandidate,
  PackFactorIssue,
  UserRole,
  PurchaseType,
} from "@/types";
import {
  categories as initialCategories,
  items as initialItems,
  suggestedItems as initialSuggested,
  mergeCandidates as initialMerges,
  packFactorIssues as initialPackIssues,
} from "@/lib/mock-data";
import { getStockLevel } from "@/lib/utils";
import { canPerform } from "@/lib/permissions";

// ---------------------------------------------------------------------------
// State shape — actions are stable; only data fields trigger subscribers
// ---------------------------------------------------------------------------

interface CatalogueState {
  role: UserRole;
  categories: Category[];
  items: Item[];
  /** O(1) lookup — kept in sync with `items` */
  itemsById: Record<string, Item>;
  searchQuery: string;
  selectedCategoryId: string | null;
  selectedSubCategoryId: string | null;
  purchaseTypeFilter: PurchaseType | "All";
  stockLevelFilter: string;
  suggestedItems: SuggestedItem[];
  mergeCandidates: MergeCandidate[];
  packFactorIssues: PackFactorIssue[];
  sidebarCollapsed: boolean;

  // Actions (stable references — never change identity)
  setRole: (role: UserRole) => void;
  setCategories: (cats: Category[]) => void;
  updateCategory: (id: string, data: Partial<Category>) => void;
  addCategory: (cat: Category) => void;
  toggleCategoryHidden: (id: string) => void;
  setItems: (items: Item[]) => void;
  addItem: (item: Item) => void;
  updateItem: (id: string, data: Partial<Item>) => void;
  deleteItem: (id: string) => void;
  hideItem: (id: string) => void;
  setSearchQuery: (q: string) => void;
  setSelectedCategoryId: (id: string | null) => void;
  setSelectedSubCategoryId: (id: string | null) => void;
  setPurchaseTypeFilter: (t: PurchaseType | "All") => void;
  setStockLevelFilter: (l: string) => void;
  acceptSuggested: (id: string) => void;
  skipSuggested: (id: string) => void;
  bulkAcceptSuggested: (ids: string[]) => void;
  bulkSkipSuggested: (ids: string[]) => void;
  mergeItems: (id: string) => void;
  skipMerge: (id: string) => void;
  resolvePackFactor: (id: string, baseUnit: string) => void;
  setSidebarCollapsed: (v: boolean) => void;
}

// ---------------------------------------------------------------------------
// Helpers — pure, cheap updates
// ---------------------------------------------------------------------------

function buildItemsById(items: Item[]): Record<string, Item> {
  const map: Record<string, Item> = Object.create(null);
  for (let i = 0; i < items.length; i++) {
    map[items[i].id] = items[i];
  }
  return map;
}

function mapReplaceById<T extends { id: string }>(
  list: T[],
  id: string,
  updater: (item: T) => T
): T[] | null {
  const idx = list.findIndex((x) => x.id === id);
  if (idx === -1) return null;
  const next = list.slice();
  next[idx] = updater(list[idx]);
  return next;
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export const useCatalogueStore = create<CatalogueState>((set, get) => ({
  role: "admin",
  categories: initialCategories,
  items: initialItems,
  itemsById: buildItemsById(initialItems),
  searchQuery: "",
  selectedCategoryId: null,
  selectedSubCategoryId: null,
  purchaseTypeFilter: "All",
  stockLevelFilter: "All",
  suggestedItems: initialSuggested,
  mergeCandidates: initialMerges,
  packFactorIssues: initialPackIssues,
  sidebarCollapsed: false,

  setRole: (role) => {
    if (get().role === role) return;
    set({ role });
  },

  setCategories: (cats) => set({ categories: cats }),

  updateCategory: (id, data) => {
    if (!canPerform(get().role, "catalogue.manageCategories")) return;
    const next = mapReplaceById(get().categories, id, (c) => ({ ...c, ...data }));
    if (next) set({ categories: next });
  },

  addCategory: (cat) => {
    if (!canPerform(get().role, "catalogue.manageCategories")) return;
    set((s) => ({ categories: s.categories.concat(cat) }));
  },

  toggleCategoryHidden: (id) => {
    if (!canPerform(get().role, "catalogue.manageCategories")) return;
    const next = mapReplaceById(get().categories, id, (c) => ({
      ...c,
      hidden: !c.hidden,
    }));
    if (next) set({ categories: next });
  },

  setItems: (items) =>
    set({ items, itemsById: buildItemsById(items) }),

  addItem: (item) => {
    if (!canPerform(get().role, "catalogue.addItem")) return;
    set((s) => ({
      items: s.items.concat(item),
      itemsById: { ...s.itemsById, [item.id]: item },
    }));
  },

  updateItem: (id, data) => {
    const current = get().itemsById[id];
    if (!current) return;
    const updated: Item = {
      ...current,
      ...data,
      updatedAt: new Date().toISOString(),
    };
    const nextItems = mapReplaceById(get().items, id, () => updated);
    if (!nextItems) return;
    set({
      items: nextItems,
      itemsById: { ...get().itemsById, [id]: updated },
    });
  },

  deleteItem: (id) => {
    if (!canPerform(get().role, "catalogue.editProduct")) return;
    if (!get().itemsById[id]) return;
    set((s) => {
      const { [id]: _, ...rest } = s.itemsById;
      return {
        items: s.items.filter((i) => i.id !== id),
        itemsById: rest,
      };
    });
  },

  hideItem: (id) => {
    if (!canPerform(get().role, "catalogue.editProduct")) return;
    const current = get().itemsById[id];
    if (!current || current.hidden) return;
    get().updateItem(id, { hidden: true });
  },

  setSearchQuery: (q) => {
    if (get().searchQuery === q) return;
    set({ searchQuery: q });
  },

  setSelectedCategoryId: (id) => {
    const s = get();
    if (s.selectedCategoryId === id && s.selectedSubCategoryId === null) return;
    set({ selectedCategoryId: id, selectedSubCategoryId: null });
  },

  setSelectedSubCategoryId: (id) => {
    if (get().selectedSubCategoryId === id) return;
    set({ selectedSubCategoryId: id });
  },

  setPurchaseTypeFilter: (t) => {
    if (get().purchaseTypeFilter === t) return;
    set({ purchaseTypeFilter: t });
  },

  setStockLevelFilter: (l) => {
    if (get().stockLevelFilter === l) return;
    set({ stockLevelFilter: l });
  },

  acceptSuggested: (id) => {
    if (!canPerform(get().role, "catalogue.reviewSuggestions")) return;
    const next = mapReplaceById(get().suggestedItems, id, (i) =>
      i.status === "accepted" ? i : { ...i, status: "accepted" as const }
    );
    if (next) set({ suggestedItems: next });
  },

  skipSuggested: (id) => {
    if (!canPerform(get().role, "catalogue.reviewSuggestions")) return;
    const next = mapReplaceById(get().suggestedItems, id, (i) =>
      i.status === "skipped" ? i : { ...i, status: "skipped" as const }
    );
    if (next) set({ suggestedItems: next });
  },

  bulkAcceptSuggested: (ids) => {
    if (!canPerform(get().role, "catalogue.reviewSuggestions")) return;
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    set((s) => ({
      suggestedItems: s.suggestedItems.map((i) =>
        idSet.has(i.id) && i.status !== "accepted"
          ? { ...i, status: "accepted" as const }
          : i
      ),
    }));
  },

  bulkSkipSuggested: (ids) => {
    if (!canPerform(get().role, "catalogue.reviewSuggestions")) return;
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    set((s) => ({
      suggestedItems: s.suggestedItems.map((i) =>
        idSet.has(i.id) && i.status !== "skipped"
          ? { ...i, status: "skipped" as const }
          : i
      ),
    }));
  },

  mergeItems: (id) => {
    if (!canPerform(get().role, "catalogue.mergeItems")) return;
    const candidate = get().mergeCandidates.find((m) => m.id === id);
    if (!candidate || candidate.status !== "pending") return;

    const nextMerges = mapReplaceById(get().mergeCandidates, id, (m) => ({
      ...m,
      status: "merged" as const,
    }));
    if (!nextMerges) return;

    const removeId = candidate.itemB.id;
    const s = get();
    if (!s.itemsById[removeId]) {
      set({ mergeCandidates: nextMerges });
      return;
    }

    const { [removeId]: _, ...restById } = s.itemsById;
    set({
      mergeCandidates: nextMerges,
      items: s.items.filter((i) => i.id !== removeId),
      itemsById: restById,
    });
  },

  skipMerge: (id) => {
    if (!canPerform(get().role, "catalogue.mergeItems")) return;
    const next = mapReplaceById(get().mergeCandidates, id, (m) =>
      m.status === "skipped" ? m : { ...m, status: "skipped" as const }
    );
    if (next) set({ mergeCandidates: next });
  },

  resolvePackFactor: (id, baseUnit) => {
    if (!canPerform(get().role, "catalogue.resolvePackFactor")) return;
    const next = mapReplaceById(get().packFactorIssues, id, (p) =>
      p.status === "resolved"
        ? p
        : { ...p, status: "resolved" as const, suggestedBaseUnit: baseUnit }
    );
    if (next) set({ packFactorIssues: next });
  },

  setSidebarCollapsed: (v) => {
    if (get().sidebarCollapsed === v) return;
    set({ sidebarCollapsed: v });
  },
}));

// ---------------------------------------------------------------------------
// Selectors — use these in components to minimize re-renders
// ---------------------------------------------------------------------------

/** Single item by id (O(1)). Prefer over scanning `items`. */
export const selectItemById = (id: string) => (s: CatalogueState) =>
  s.itemsById[id];

/** Visible (non-hidden) categories, sorted by order. */
export const selectVisibleCategories = (s: CatalogueState) =>
  s.categories.filter((c) => !c.hidden).sort((a, b) => a.order - b.order);

/**
 * Filtered catalogue list. Subscribe only when filters or items change.
 * Use with `useShallow` when selecting multiple fields.
 */
export function selectFilteredItems(s: CatalogueState): Item[] {
  const {
    items,
    searchQuery,
    selectedCategoryId,
    selectedSubCategoryId,
    purchaseTypeFilter,
    stockLevelFilter,
  } = s;

  const q = searchQuery.trim().toLowerCase();
  const hasQuery = q.length > 0;

  const result: Item[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.hidden) continue;
    if (selectedCategoryId && item.categoryId !== selectedCategoryId) continue;
    if (selectedSubCategoryId && item.subCategoryId !== selectedSubCategoryId)
      continue;
    if (purchaseTypeFilter !== "All" && item.purchaseType !== purchaseTypeFilter)
      continue;
    if (stockLevelFilter !== "All") {
      if (getStockLevel(item.stock, item.reorderLevel) !== stockLevelFilter)
        continue;
    }
    if (hasQuery) {
      const nameMatch = item.name.toLowerCase().includes(q);
      const skuMatch = item.sku.toLowerCase().includes(q);
      let brandMatch = false;
      if (!nameMatch && !skuMatch) {
        for (let p = 0; p < item.packs.length; p++) {
          if (item.packs[p].brand.toLowerCase().includes(q)) {
            brandMatch = true;
            break;
          }
        }
      }
      if (!nameMatch && !skuMatch && !brandMatch) continue;
    }
    result.push(item);
  }
  return result;
}

export const selectPendingSuggested = (s: CatalogueState) =>
  s.suggestedItems.filter((i) => i.status === "pending");

export const selectPendingMerges = (s: CatalogueState) =>
  s.mergeCandidates.filter((m) => m.status === "pending");

export const selectPendingPackFactors = (s: CatalogueState) =>
  s.packFactorIssues.filter((p) => p.status === "pending");

// ---------------------------------------------------------------------------
// Convenience hooks — prefer these over `useCatalogueStore()` bare
// ---------------------------------------------------------------------------

/** UI chrome only — does not re-render when catalogue data changes. */
export function useSidebarCollapsed() {
  return useCatalogueStore(
    useShallow((s) => ({
      sidebarCollapsed: s.sidebarCollapsed,
      setSidebarCollapsed: s.setSidebarCollapsed,
    }))
  );
}

/** Role + setter without subscribing to data arrays. */
export function useRole() {
  return useCatalogueStore(
    useShallow((s) => ({ role: s.role, setRole: s.setRole }))
  );
}

/** Filter controls for the browser. */
export function useCatalogueFilters() {
  return useCatalogueStore(
    useShallow((s) => ({
      searchQuery: s.searchQuery,
      setSearchQuery: s.setSearchQuery,
      selectedCategoryId: s.selectedCategoryId,
      setSelectedCategoryId: s.setSelectedCategoryId,
      selectedSubCategoryId: s.selectedSubCategoryId,
      setSelectedSubCategoryId: s.setSelectedSubCategoryId,
      purchaseTypeFilter: s.purchaseTypeFilter,
      setPurchaseTypeFilter: s.setPurchaseTypeFilter,
      stockLevelFilter: s.stockLevelFilter,
      setStockLevelFilter: s.setStockLevelFilter,
    }))
  );
}

/** Filtered items for the catalogue grid/list. */
export function useFilteredItems() {
  return useCatalogueStore(selectFilteredItems);
}

/** O(1) item lookup. */
export function useItem(id: string | undefined) {
  return useCatalogueStore((s) => (id ? s.itemsById[id] : undefined));
}
