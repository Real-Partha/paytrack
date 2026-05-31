import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDate(dateStr: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(dateStr));
}

export function formatDateShort(dateStr: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
  }).format(new Date(dateStr));
}

export function formatDateTime(dateStr: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(dateStr));
}

export function getInitials(name: string): string {
  return name
    .split(" ")
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
}

export function getMethodIcon(type: string): string {
  switch (type) {
    case "UPI": return "📱";
    case "CARD": return "💳";
    case "CASH": return "💵";
    case "NETBANKING": return "🏦";
    default: return "💰";
  }
}

export function getCardBrandColor(cardType?: string): string {
  switch (cardType) {
    case "VISA": return "#1a1f71";
    case "MASTERCARD": return "#eb001b";
    case "AMEX": return "#007bc1";
    case "RUPAY": return "#097939";
    default: return "#374151";
  }
}

export function percentChange(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return ((current - previous) / previous) * 100;
}

const COLORS = [
  "#7c3aed", "#ec4899", "#06b6d4", "#10b981",
  "#f59e0b", "#ef4444", "#3b82f6", "#8b5cf6",
  "#f97316", "#14b8a6", "#84cc16", "#6366f1",
];

export function avatarColor(index: number): string {
  return COLORS[index % COLORS.length];
}
