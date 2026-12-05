"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  LayoutGrid,
  FolderTree,
  PlusCircle,
  Layers,
  Lightbulb,
  GitMerge,
  ChevronLeft,
  ChevronRight,
  Hotel,
  ClipboardList,
  FilePlus2,
  PackageCheck,
  Receipt,
  CreditCard,
  BookOpen,
  Building2,
  TrendingUp,
  Zap,
  CopyCheck,
  FileMinus2,
  X,
  ShoppingCart,
  FileSpreadsheet,
  Package,
  Warehouse,
  ClipboardCheck,
  AlertTriangle,
  TrendingDown,
  Clock,
  Wrench,
  PackageX,
  Activity,
  ChefHat,
  FlaskConical,
  CalendarClock,
  Flame,
  BadgeCheck,
  Soup,
  BarChart3,
  LineChart,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useProcurementStore } from "@/store/useProcurementStore";
import { useLayoutUiStore } from "@/store/useLayoutUiStore";
import { useShallow } from "zustand/react/shallow";
import { Button } from "@/components/ui/button";
import { canViewScreen, formatRoleLabel } from "@/lib/procurement-utils";
import { ProcurementScreenId } from "@/types/procurement";
import type { CatalogueScreenId } from "@/lib/permissions";
import type { StockScreenId } from "@/types/stock";
import type { RecipeScreenId } from "@/types/recipes";

interface CatalogueNavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  screen: CatalogueScreenId;
}

const catalogueNavItems: CatalogueNavItem[] = [
  { href: "/", label: "Catalogue Browser", icon: LayoutGrid, screen: "C1" },
  { href: "/add-item", label: "Add Item", icon: PlusCircle, screen: "C4" },
  { href: "/categories", label: "Categories", icon: FolderTree, screen: "C5" },
  { href: "/pack-factor", label: "Pack Factor Queue", icon: Layers, screen: "C6" },
  { href: "/suggested", label: "Suggested Additions", icon: Lightbulb, screen: "C7" },
  { href: "/merge", label: "Merge Items", icon: GitMerge, screen: "C8" },
];

interface ProcurementNavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  screen: ProcurementScreenId;
  badgeKey?: "quoted" | "pendingBills" | "dups" | "openPOs";
}

interface StockNavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  screen: StockScreenId;
}

interface RecipeNavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  screen: RecipeScreenId;
}

const recipeNavItems: RecipeNavItem[] = [
  { href: "/recipes", label: "Recipe List", icon: ChefHat, screen: "R1" },
  { href: "/recipes/new", label: "Recipe Editor", icon: FilePlus2, screen: "R2" },
  { href: "/recipes/trials", label: "Scale-up Trials", icon: FlaskConical, screen: "R4" },
  { href: "/production/forecast", label: "Sales & Demand Forecast", icon: LineChart, screen: "R5" },
  { href: "/production/plan", label: "Production Plan", icon: CalendarClock, screen: "R5" },
  { href: "/production/batches", label: "Production Batches", icon: Flame, screen: "R6" },
  { href: "/production/quality", label: "Batch Quality Check", icon: BadgeCheck, screen: "R7" },
  { href: "/production/semi-prepared", label: "Finished & Semi-Prepared", icon: Soup, screen: "R8" },
  { href: "/production/history", label: "Batch History & Variance", icon: BarChart3, screen: "R9" },
];

const stockNavItems: StockNavItem[] = [
  { href: "/stock/visibility", label: "Stock Visibility", icon: Warehouse, screen: "S1" },
  { href: "/stock/products", label: "Product Detail", icon: Package, screen: "S2" },
  { href: "/stock/ledger", label: "Stock Ledger", icon: BookOpen, screen: "S3" },
  { href: "/stock/issue", label: "Issue Stock", icon: PackageCheck, screen: "S4" },
  { href: "/stock/adjustment", label: "Stock Adjustment", icon: Activity, screen: "S5" },
  { href: "/stock/physical-count", label: "Physical Count", icon: ClipboardCheck, screen: "S6" },
  { href: "/stock/reorder", label: "Reorder & Low Stock", icon: TrendingDown, screen: "S7" },
  { href: "/stock/reusable", label: "Reusable Items", icon: Wrench, screen: "S8" },
  { href: "/stock/negative", label: "Negative Stock", icon: AlertTriangle, screen: "S9" },
  { href: "/stock/slow", label: "Slow & Stuck Stock", icon: Clock, screen: "S10" },
];

const procurementNavItems: ProcurementNavItem[] = [
  { href: "/procurement/requests", label: "Purchase Requests", icon: ClipboardList, screen: "P1" },
  { href: "/procurement/requests/new", label: "New Request", icon: FilePlus2, screen: "P2" },
  { href: "/procurement/orders", label: "Purchase Orders", icon: ShoppingCart, screen: "PO_LIST", badgeKey: "openPOs" },
  { href: "/procurement/orders/new", label: "Create Direct PO", icon: FileSpreadsheet, screen: "PO_NEW" },
  { href: "/procurement/receive", label: "Receive Goods", icon: PackageCheck, screen: "P4", badgeKey: "quoted" },
  { href: "/procurement/direct-stock-in", label: "Direct Stock-In", icon: Zap, screen: "P12" },
  { href: "/procurement/bills", label: "Bill Register", icon: Receipt, screen: "P6", badgeKey: "pendingBills" },
  { href: "/procurement/payments", label: "Vendor Payments", icon: CreditCard, screen: "P8" },
  { href: "/procurement/vendors/statements", label: "Vendor Statements", icon: BookOpen, screen: "P9" },
  { href: "/procurement/vendors", label: "Vendor Master", icon: Building2, screen: "P10" },
  { href: "/procurement/price-watch", label: "Price Watch", icon: TrendingUp, screen: "P11" },
  { href: "/procurement/duplicate-bills", label: "Duplicate Bills", icon: CopyCheck, screen: "P13", badgeKey: "dups" },
  { href: "/procurement/credit-notes", label: "Credit Notes", icon: FileMinus2, screen: "P14" },
];

export function Sidebar() {
  const pathname = usePathname();
  const { sidebarCollapsed, setSidebarCollapsed, role } = useCatalogueStore(
    useShallow((s) => ({
      sidebarCollapsed: s.sidebarCollapsed,
      setSidebarCollapsed: s.setSidebarCollapsed,
      role: s.role,
    }))
  );
  const { mobileMenuOpen, setMobileMenuOpen } = useLayoutUiStore();

  const counts = useProcurementStore(
    useShallow((s) => ({
      quoted: s.purchaseOrders.filter(
        (o) =>
          o.status === "Ordered" ||
          o.status === "Placed" ||
          o.status === "Acknowledged" ||
          o.status === "Partially Delivered"
      ).length,
      openPOs: s.purchaseOrders.filter(
        (o) =>
          o.status === "Ordered" ||
          o.status === "Placed" ||
          o.status === "Partially Delivered"
      ).length,
      pendingBills: s.bills.filter((b) => b.status === "Pending").length,
      dups: s.duplicatePairs.filter((d) => d.status === "pending").length,
    }))
  );

  const isProcurementActive = pathname.startsWith("/procurement");

  const visibleCatalogueNav = catalogueNavItems.filter((item) =>
    canViewScreen(role, item.screen)
  );
  const visibleProcurementNav = procurementNavItems.filter((item) =>
    canViewScreen(role, item.screen)
  );
  const visibleStockNav = stockNavItems.filter((item) =>
    canViewScreen(role, item.screen)
  );
  const visibleRecipeNav = recipeNavItems.filter((item) =>
    canViewScreen(role, item.screen)
  );

  const renderNavLink = (
    href: string,
    label: string,
    Icon: React.ComponentType<{ className?: string }>,
    screen: string,
    isActive: boolean,
    badgeCount?: number
  ) => (
    <Link key={href} href={href} onClick={() => setMobileMenuOpen(false)}>
      <div
        className={cn(
          "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
          isActive
            ? "bg-primary/10 text-primary"
            : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
        )}
      >
        <Icon className="h-4 w-4 shrink-0" />
        {!sidebarCollapsed && <span className="flex-1 truncate">{label}</span>}
        {!sidebarCollapsed && badgeCount !== undefined && badgeCount > 0 && (
          <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
            {badgeCount}
          </span>
        )}
        {!sidebarCollapsed && (
          <span className="text-[10px] font-normal text-slate-400">{screen}</span>
        )}
      </div>
    </Link>
  );

  return (
    <>
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden print:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}
      <motion.aside
        initial={false}
        animate={{ width: sidebarCollapsed ? 72 : 260 }}
        transition={{ duration: 0.2 }}
        className={cn(
          "fixed left-0 top-0 z-40 flex h-screen flex-col border-r border-slate-200 bg-white print:hidden transition-transform duration-200 md:translate-x-0",
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-white">
              <Hotel className="h-5 w-5" />
            </div>
            {!sidebarCollapsed && (
              <div className="overflow-hidden">
                <p className="font-heading text-lg font-semibold text-slate-900">HotelPro</p>
                <p className="text-xs text-slate-500">
                  {pathname.startsWith("/recipes") || pathname.startsWith("/production")
                    ? "Recipes & Production"
                    : pathname.startsWith("/stock")
                    ? "Stock & Store"
                    : isProcurementActive
                    ? "Procurement ERP"
                    : "Catalogue Module"}
                </p>
              </div>
            )}
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setMobileMenuOpen(false)}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto p-3">
          {visibleCatalogueNav.length > 0 && (
          <div>
            {!sidebarCollapsed && (
              <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Module 1 · Catalogue
              </p>
            )}
            <div className="space-y-0.5">
              {visibleCatalogueNav.map((item) => {
                const isActive =
                  pathname === item.href ||
                  (item.href !== "/" && pathname.startsWith(item.href));
                return renderNavLink(
                  item.href,
                  item.label,
                  item.icon,
                  item.screen,
                  isActive
                );
              })}
            </div>
          </div>
          )}

          {visibleProcurementNav.length > 0 && (
          <div className="border-t border-slate-100 pt-3">
            {!sidebarCollapsed && (
              <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Module 2 · Procurement
              </p>
            )}
            <div className="space-y-0.5">
              {visibleProcurementNav.map((item) => {
                const isActive =
                  item.href === "/procurement/requests"
                    ? pathname === "/procurement/requests" ||
                      (pathname.startsWith("/procurement/requests/") &&
                        pathname !== "/procurement/requests/new")
                    : item.href === "/procurement/orders"
                    ? pathname === "/procurement/orders" ||
                      (pathname.startsWith("/procurement/orders/") &&
                        pathname !== "/procurement/orders/new")
                    : item.href === "/procurement/vendors"
                    ? pathname === "/procurement/vendors"
                    : item.href === "/procurement/bills"
                    ? pathname === "/procurement/bills" ||
                      pathname.startsWith("/procurement/bills/")
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);

                const badge = item.badgeKey ? counts[item.badgeKey] : undefined;

                return renderNavLink(
                  item.href,
                  item.label,
                  item.icon,
                  item.screen,
                  isActive,
                  badge
                );
              })}
            </div>
          </div>
          )}

          {visibleStockNav.length > 0 && (
          <div className="border-t border-slate-100 pt-3">
            {!sidebarCollapsed && (
              <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Module 3 · Stock & Store
              </p>
            )}
            <div className="space-y-0.5">
              {visibleStockNav.map((item) => {
                const isActive =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                return renderNavLink(
                  item.href,
                  item.label,
                  item.icon,
                  item.screen,
                  isActive
                );
              })}
            </div>
          </div>
          )}

          {visibleRecipeNav.length > 0 && (
          <div className="border-t border-slate-100 pt-3">
            {!sidebarCollapsed && (
              <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Recipes & Production
              </p>
            )}
            <div className="space-y-0.5">
              {visibleRecipeNav.map((item) => {
                const isActive =
                  item.href === "/recipes"
                    ? pathname === "/recipes"
                    : item.href === "/recipes/new"
                    ? pathname === "/recipes/new" ||
                      (pathname.startsWith("/recipes/") &&
                        pathname !== "/recipes/trials" &&
                        !pathname.endsWith("/sop"))
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return renderNavLink(
                  item.href,
                  item.label,
                  item.icon,
                  item.screen,
                  isActive
                );
              })}
            </div>
          </div>
          )}

          {visibleCatalogueNav.length === 0 &&
            visibleProcurementNav.length === 0 &&
            visibleStockNav.length === 0 &&
            visibleRecipeNav.length === 0 &&
            !sidebarCollapsed && (
              <p className="px-3 py-2 text-xs text-slate-500">
                No screens are assigned to this role.
              </p>
            )}
        </nav>

        <div className="border-t border-slate-200 p-3">
          {!sidebarCollapsed && (
            <div className="mb-3 rounded-lg bg-slate-50 p-3">
              <p className="text-xs font-medium text-slate-500">Current Role</p>
              <p className="text-sm font-semibold text-slate-800">
                {formatRoleLabel(role)}
              </p>
            </div>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="hidden w-full justify-start gap-2 md:flex"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4" />
                <span>Collapse</span>
              </>
            )}
          </Button>
        </div>
      </motion.aside>
    </>
  );
}
