import type { Metadata } from "next";
import "./globals.css";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { MainShell } from "@/components/layout/MainShell";
import { RouteAccessGuard } from "@/components/auth/RouteAccessGuard";

export const metadata: Metadata = {
  title: "HotelPro · Catalogue",
  description: "Hotel Inventory Management System - Catalogue Module",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <div className="flex min-h-screen">
          <Sidebar />
          <MainShell>
            <Header />
            <main className="flex-1 p-6">
              <RouteAccessGuard>{children}</RouteAccessGuard>
            </main>
          </MainShell>
        </div>
      </body>
    </html>
  );
}
