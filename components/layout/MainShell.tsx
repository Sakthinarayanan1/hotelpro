"use client";

import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useReorderPersistence } from "@/lib/reorder-persistence";
import { useStockIssuePersistence } from "@/lib/stock-issue-persistence";
import { cn } from "@/lib/utils";

export function MainShell({ children }: { children: React.ReactNode }) {
  const sidebarCollapsed = useCatalogueStore((s) => s.sidebarCollapsed);
  useReorderPersistence();
  useStockIssuePersistence();

  return (
    <div
      className={cn(
        "flex min-w-0 flex-1 flex-col transition-all duration-200 print:pl-0",
        sidebarCollapsed ? "md:pl-[72px]" : "md:pl-[260px]"
      )}
    >
      {children}
    </div>
  );
}
