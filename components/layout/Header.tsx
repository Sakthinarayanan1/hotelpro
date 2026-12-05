"use client";

import { usePathname, useRouter } from "next/navigation";
import { Menu, Search, User } from "lucide-react";
import { NotificationsBell } from "@/components/layout/NotificationsBell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useLayoutUiStore } from "@/store/useLayoutUiStore";
import { useShallow } from "zustand/react/shallow";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UserRole } from "@/types";
import {
  canViewScreen,
  defaultRouteForRole,
  screenForPath,
} from "@/lib/permissions";

const titles: Record<string, string> = {
  "/": "Catalogue Browser",
  "/add-item": "Add Item",
  "/categories": "Categories & Sub-categories",
  "/pack-factor": "Pack Factor Queue",
  "/suggested": "Suggested Additions",
  "/merge": "Merge Items",
  "/procurement/requests": "P1 · Purchase Requests",
  "/procurement/requests/new": "P2 · New Multi-Item Requisition",
  "/procurement/orders": "Purchase Orders",
  "/procurement/orders/new": "Create Purchase Order",
  "/procurement/receive": "P4 · Receive Goods",
  "/procurement/bills": "P6 · Bill Register",
  "/procurement/payments": "P8 · Record Vendor Payment",
  "/procurement/vendors/statements": "P9 · Vendor List & Statement",
  "/procurement/vendors": "P10 · Vendor Master",
  "/procurement/price-watch": "P11 · Price Watch",
  "/procurement/direct-stock-in": "P12 · Direct Stock-In",
  "/procurement/duplicate-bills": "P13 · Duplicate Bill Review",
  "/procurement/credit-notes": "P14 · Credit Note & Refund",
  "/stock/issue": "S4 · Issue Stock",
  "/recipes": "R1 · Recipe List",
  "/recipes/new": "R2 · New Recipe",
  "/recipes/trials": "R4 · Scale-up Trials",
  "/production/plan": "R5 · Production Plan",
  "/production/batches": "R6 · Production Batches",
  "/production/quality": "R7 · Batch Quality Check",
  "/production/semi-prepared": "R8 · Semi-prepared Stock",
  "/production/history": "R9 · Batch History & Variance",
  "/orders/create": "O1 · Create & Track Orders",
  "/orders/planning": "O2 · Admin Order Planning",
  "/orders/stock-verify": "O3 · Store Stock Verification",
  "/orders/kitchen": "O4 · Chef Kitchen Processing",
  "/orders/urgent-requests": "O5 · Urgent Replenishment",
};

export function Header() {
  const pathname = usePathname();
  const { role, setRole, searchQuery, setSearchQuery } = useCatalogueStore(
    useShallow((s) => ({
      role: s.role,
      setRole: s.setRole,
      searchQuery: s.searchQuery,
      setSearchQuery: s.setSearchQuery,
    }))
  );
  const setMobileMenuOpen = useLayoutUiStore((s) => s.setMobileMenuOpen);
  const router = useRouter();

  // Prototype role simulation: the selected role is the session identity.
  // Switching role re-renders the sidebar/actions and leaves any screen the
  // new role may not open.
  const handleRoleChange = (next: UserRole) => {
    setRole(next);
    const screen = screenForPath(pathname);
    if (screen && !canViewScreen(next, screen)) {
      router.replace(defaultRouteForRole(next));
    }
  };

  const isProcurement = pathname.startsWith("/procurement");
  const isStock = pathname.startsWith("/stock");
  const isRecipes = pathname.startsWith("/recipes") || pathname.startsWith("/production");
  const isOrders = pathname.startsWith("/orders");

  const title =
    titles[pathname] ||
    (pathname.startsWith("/item/")
      ? "Item Detail"
      : pathname.startsWith("/edit/")
      ? "Product Editor"
      : pathname.startsWith("/procurement/reorder/")
      ? "Reorder Request Detail"
      : pathname.startsWith("/procurement/requests/")
      ? "P3 · Requisition Review & PO Placement"
      : pathname.startsWith("/procurement/orders/")
      ? "Purchase Order Detail"
      : pathname.startsWith("/procurement/receive/receipts/")
      ? "P4 · Goods Receipt Detail"
      : pathname.startsWith("/procurement/receive/")
      ? "P4 · Receive Goods"
      : pathname.startsWith("/procurement/bills/")
      ? "P7 · Bill Detail & Approval"
      : pathname.startsWith("/procurement/vendors/statements/")
      ? "P9 · Vendor Statement"
      : pathname.startsWith("/stock")
      ? "Stock & Store"
      : pathname.endsWith("/sop") && pathname.startsWith("/recipes/")
      ? "R3 · Kitchen SOP View"
      : pathname.startsWith("/recipes/")
      ? "R2 · Recipe Editor"
      : pathname.startsWith("/production/batches/")
      ? "R6 · Production Batch Execution"
      : "HotelPro");

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/80 px-4 backdrop-blur-sm md:px-6 print:hidden">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="font-heading text-lg font-semibold text-slate-900 md:text-xl">
            {title}
          </h1>
          <p className="text-xs text-slate-500">
            {isOrders
              ? "Order Planning & Kitchen Workflow"
              : isRecipes
              ? "Module 4 · Recipes & Production"
              : isProcurement
              ? "Module 2 · Purchase & Procurement"
              : isStock
              ? "Module 3 · Stock & Store"
              : "Module 1 · Catalogue"}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {pathname === "/" && (
          <div className="relative hidden w-72 md:block">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search items, SKU, brands..."
              className="pl-9"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        )}

        <Select value={role} onValueChange={(v) => handleRoleChange(v as UserRole)}>
          <SelectTrigger className="w-[165px]" title="Prototype role simulation">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="admin">Admin</SelectItem>
            <SelectItem value="manager">Manager</SelectItem>
            <SelectItem value="cashier">Cashier</SelectItem>
            <SelectItem value="purchase_manager">Purchase Manager</SelectItem>
            <SelectItem value="store_manager">Store Manager</SelectItem>
            <SelectItem value="store_keeper">Store Keeper</SelectItem>
            <SelectItem value="chef">Chef</SelectItem>
            <SelectItem value="kitchen_head">Kitchen Head</SelectItem>
            <SelectItem value="kitchen_floor">Kitchen Floor</SelectItem>
            <SelectItem value="quality_staff">Quality Staff</SelectItem>
            <SelectItem value="accounts">Accounts</SelectItem>
            <SelectItem value="owner">Owner</SelectItem>
          </SelectContent>
        </Select>

        <NotificationsBell />
        <div className="hidden h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary sm:flex">
          <User className="h-4 w-4" />
        </div>
      </div>
    </header>
  );
}
