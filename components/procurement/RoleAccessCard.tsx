"use client";

import { ShieldAlert, Lock } from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import {
  allowedRolesLabel as getAllowedRolesLabel,
  canViewScreen,
  ROLE_LABELS,
  SCREEN_LABELS,
  type ScreenId,
} from "@/lib/permissions";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface RoleAccessCardProps {
  screen: ScreenId;
  title?: string;
  /** Kept for backwards compatibility; the permitted roles are derived centrally. */
  allowedRolesLabel?: string;
}

export function RoleAccessGate({
  screen,
  title,
  children,
}: RoleAccessCardProps & { children: React.ReactNode }) {
  const role = useCatalogueStore((s) => s.role);
  const allowed = canViewScreen(role, screen);

  if (!allowed) {
    return (
      <Card className="mx-auto max-w-xl border-amber-200 bg-amber-50/50">
        <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="font-heading text-lg font-semibold text-slate-900">
            Access Restricted for {ROLE_LABELS[role]}
          </h2>
          <p className="text-sm text-slate-600">
            <strong>{title ?? SCREEN_LABELS[screen]}</strong> ({screen}) is restricted to:{" "}
            <span className="font-medium text-slate-900">{getAllowedRolesLabel(screen)}</span>.
          </p>
          <p className="text-xs text-slate-500">
            Switch your role using the role selector in the top header to test this workflow.
          </p>
        </CardContent>
      </Card>
    );
  }

  return <>{children}</>;
}

export function ReadOnlyRoleNotice({
  message,
}: {
  message: string;
}) {
  const role = useCatalogueStore((s) => s.role);
  return (
    <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
      <ShieldAlert className="h-4 w-4 shrink-0" />
      <span className="flex-1">{message}</span>
      <Badge variant="warning" className="shrink-0">
        {ROLE_LABELS[role]} · View Only
      </Badge>
    </div>
  );
}
