import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(value);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

export function getStockLevel(stock: number, reorderLevel: number): "In Stock" | "Low" | "Critical" | "Out of Stock" {
  if (stock <= 0) return "Out of Stock";
  if (stock <= reorderLevel * 0.5) return "Critical";
  if (stock <= reorderLevel) return "Low";
  return "In Stock";
}

export function stockLevelColor(level: string): string {
  switch (level) {
    case "In Stock":
      return "bg-emerald-100 text-emerald-800";
    case "Low":
      return "bg-amber-100 text-amber-800";
    case "Critical":
      return "bg-orange-100 text-orange-800";
    case "Out of Stock":
      return "bg-red-100 text-red-800";
    default:
      return "bg-slate-100 text-slate-800";
  }
}
