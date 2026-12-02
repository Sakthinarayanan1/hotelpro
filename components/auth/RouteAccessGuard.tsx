"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldX, ArrowRight } from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import {
  allowedRolesLabel,
  canViewScreen,
  defaultRouteForRole,
  ROLE_LABELS,
  SCREEN_LABELS,
  screenForPath,
} from "@/lib/permissions";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

/**
 * Route-level authorization. Hiding a sidebar link is not authorization:
 * this guard blocks direct URL access to every screen in both modules.
 */
export function RouteAccessGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const role = useCatalogueStore((s) => s.role);

  const screen = screenForPath(pathname);
  if (screen && !canViewScreen(role, screen)) {
    return (
      <Card className="mx-auto mt-8 max-w-xl border-rose-200 bg-rose-50/50">
        <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-700">
            <ShieldX className="h-6 w-6" />
          </div>
          <h2 className="font-heading text-lg font-semibold text-slate-900">
            Unauthorized Access
          </h2>
          <p className="text-sm text-slate-600">
            <strong>{SCREEN_LABELS[screen]}</strong> is not available to the{" "}
            <strong>{ROLE_LABELS[role]}</strong> role. Authorized roles:{" "}
            <span className="font-medium text-slate-900">{allowedRolesLabel(screen)}</span>.
          </p>
          <Link href={defaultRouteForRole(role)}>
            <Button variant="outline" className="gap-2">
              Go to my landing page <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <p className="text-xs text-slate-500">
            This is a prototype role simulation — switch role from the header selector.
          </p>
        </CardContent>
      </Card>
    );
  }

  return <>{children}</>;
}
