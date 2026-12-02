"use client";

import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Edit,
  Plus,
  Users,
  Package,
  TrendingUp,
  DollarSign,
  Warehouse,
} from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useCatalogueStore } from "@/store/useCatalogueStore";
import { canPerform } from "@/lib/permissions";
import { getStockLevel, stockLevelColor, formatCurrency, formatNumber } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ItemImage } from "@/components/catalogue/ItemImage";
import { cn } from "@/lib/utils";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default function ItemDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { items, categories, role } = useCatalogueStore();
  const item = items.find((i) => i.id === params.id);

  if (!item) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <p className="text-slate-500">Item not found</p>
        <Button variant="outline" className="mt-4" onClick={() => router.push("/")}>
          Back to catalogue
        </Button>
      </div>
    );
  }

  const cat = categories.find((c) => c.id === item.categoryId);
  const sub = cat?.subCategories.find((s) => s.id === item.subCategoryId);
  const level = getStockLevel(item.stock, item.reorderLevel);
  const chartData = item.consumptionTrend.map((v, i) => ({
    month: months[i],
    qty: v,
  }));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <ItemImage
          src={item.imageUrl}
          name={item.name}
          size="lg"
          className="rounded-xl"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="font-heading text-2xl font-semibold text-slate-900">{item.name}</h1>
            <Badge className={stockLevelColor(level)}>{level}</Badge>
          </div>
          <p className="text-sm text-slate-500">
            {item.sku} · {cat?.name} / {sub?.name} · {item.purchaseType}
          </p>
        </div>
        <div className="flex gap-2">
          {canPerform(role, "catalogue.editProduct") && (
            <Link href={`/edit/${item.id}`}>
              <Button variant="outline" className="gap-2">
                <Edit className="h-4 w-4" /> Edit
              </Button>
            </Link>
          )}
          {canPerform(role, "catalogue.editProduct") && (
            <Button variant="outline" className="gap-2">
              <Plus className="h-4 w-4" /> Add pack
            </Button>
          )}
          <Button variant="outline" className="gap-2">
            <Users className="h-4 w-4" /> View vendors
          </Button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Current Stock",
            value: `${formatNumber(item.stock)} ${item.baseUnit}`,
            icon: Warehouse,
            color: "text-blue-600 bg-blue-50",
          },
          {
            label: "Last Cost",
            value: formatCurrency(item.lastCost),
            icon: DollarSign,
            color: "text-emerald-600 bg-emerald-50",
          },
          {
            label: "Vendors",
            value: String(item.vendors.length),
            icon: Users,
            color: "text-violet-600 bg-violet-50",
          },
          {
            label: "Pack Variants",
            value: String(item.packs.length),
            icon: Package,
            color: "text-amber-600 bg-amber-50",
          },
        ].map((card) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <Card>
              <CardContent className="flex items-center gap-4 p-4">
                <div className={cn("flex h-10 w-10 items-center justify-center rounded-lg", card.color)}>
                  <card.icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">{card.label}</p>
                  <p className="text-lg font-semibold text-slate-900">{card.value}</p>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Pack variants */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Pack Variants</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                  <th className="pb-3 font-medium">Brand</th>
                  <th className="pb-3 font-medium">Pack Size</th>
                  <th className="pb-3 font-medium">Factor</th>
                  <th className="pb-3 font-medium">Stock</th>
                  <th className="pb-3 font-medium">Last Cost</th>
                  <th className="pb-3 font-medium">Share</th>
                  <th className="pb-3 font-medium">Vendor</th>
                </tr>
              </thead>
              <tbody>
                {item.packs.map((pack) => (
                  <tr key={pack.id} className="border-b border-slate-50">
                    <td className="py-3 font-medium text-slate-800">{pack.brand}</td>
                    <td className="py-3 text-slate-600">{pack.packSize}</td>
                    <td className="py-3 text-slate-600">{pack.factor}×</td>
                    <td className="py-3">{formatNumber(pack.stock)}</td>
                    <td className="py-3">{formatCurrency(pack.lastCost)}</td>
                    <td className="py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${pack.percentageShare}%` }}
                          />
                        </div>
                        <span className="text-xs text-slate-500">{pack.percentageShare}%</span>
                      </div>
                    </td>
                    <td className="py-3 text-slate-500">{pack.vendor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Consumption trend */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <TrendingUp className="h-4 w-4" /> Consumption Trend (12 months)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} stroke="#94a3b8" />
                <YAxis tick={{ fontSize: 12 }} stroke="#94a3b8" />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    border: "1px solid #e2e8f0",
                    fontSize: 12,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="qty"
                  stroke="#2563eb"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {item.description && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Description</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-slate-600">{item.description}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
