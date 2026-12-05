"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { useOrderPlanningStore } from "@/store/useOrderPlanningStore";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";

export function NotificationsBell() {
  const role = useCatalogueStore((s) => s.role);
  const { notifications, markNotificationsRead } = useOrderPlanningStore();
  const [open, setOpen] = useState(false);

  const roleNotifications = notifications.filter((n) =>
    n.targetRoles.includes(role)
  );
  const unreadCount = roleNotifications.filter((n) => !n.read).length;

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="relative"
        onClick={() => setOpen(true)}
        aria-label="Workflow Notifications"
      >
        <Bell className="h-5 w-5 text-slate-500" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unreadCount}
          </span>
        )}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <div className="flex items-center justify-between pr-6">
              <DialogTitle>Workflow Notifications</DialogTitle>
              {unreadCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-1 text-xs"
                  onClick={() => markNotificationsRead(role)}
                >
                  <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                </Button>
              )}
            </div>
            <DialogDescription>
              Live updates for your current role across orders, plans, and urgent stock requests.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-80 space-y-2 overflow-y-auto">
            {roleNotifications.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">
                No notifications for this role yet.
              </p>
            ) : (
              roleNotifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-lg border p-3 text-sm ${
                    n.read ? "border-slate-100 bg-white" : "border-blue-200 bg-blue-50/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-slate-900">{n.title}</p>
                    {!n.read && <Badge variant="default">New</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                    <span>{n.createdAt.slice(0, 16).replace("T", " ")}</span>
                    {n.link && (
                      <Link
                        href={n.link}
                        onClick={() => setOpen(false)}
                        className="font-medium text-primary hover:underline"
                      >
                        Open Screen →
                      </Link>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
