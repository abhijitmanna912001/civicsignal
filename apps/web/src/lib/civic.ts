// Shared CivicSignal vocabulary for the web app. Values mirror the enums in
// services/api/prisma/schema.prisma; the web app never imports Prisma (the browser
// does not reach the database).
import type { LucideIcon } from "lucide-react";
import { CircleHelp, Construction, Droplets, Lightbulb, Trash2, Waves } from "lucide-react";

export const CATEGORIES = ["POTHOLE", "GARBAGE", "WATER_LEAK", "STREETLIGHT", "DRAINAGE", "OTHER"] as const;
export type Category = (typeof CATEGORIES)[number];

export const STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED", "REJECTED"] as const;
export type Status = (typeof STATUSES)[number];

export const CATEGORY_META: Record<Category, { label: string; hint: string; icon: LucideIcon }> = {
  POTHOLE: { label: "Pothole", hint: "Holes, cracks or sunken road", icon: Construction },
  GARBAGE: { label: "Garbage", hint: "Overflowing bins or dumping", icon: Trash2 },
  WATER_LEAK: { label: "Water leak", hint: "Burst pipes, leaking hydrants", icon: Droplets },
  STREETLIGHT: { label: "Streetlight", hint: "Lights out or flickering", icon: Lightbulb },
  DRAINAGE: { label: "Drainage", hint: "Blocked drains, standing water", icon: Waves },
  OTHER: { label: "Something else", hint: "Signs, manholes, footpaths", icon: CircleHelp },
};

export const STATUS_META: Record<Status, { label: string; className: string }> = {
  OPEN: { label: "Open", className: "border-rule bg-card text-ink" },
  IN_PROGRESS: { label: "In progress", className: "border-transparent bg-signal-tint text-signal-strong" },
  RESOLVED: { label: "Resolved", className: "border-transparent bg-signal text-white" },
  REJECTED: { label: "Closed", className: "border-transparent bg-muted text-slate" },
};

// Display bands over the deterministic priorityScore (ARCHITECTURE.md 4.4). The score itself
// is computed by the Node API, never in the browser.
export type PriorityBand = "critical" | "high" | "standard";

export function priorityBand(score: number): PriorityBand {
  if (score >= 100) return "critical";
  if (score >= 80) return "high";
  return "standard";
}

export const PRIORITY_META: Record<PriorityBand, { label: string; className: string }> = {
  critical: { label: "Critical", className: "bg-hazard text-white" },
  high: { label: "High", className: "bg-marking text-ink" },
  standard: { label: "Standard", className: "bg-secondary text-ink" },
};

// Fixed locale and time zone so server-rendered dates are deterministic.
const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

export function formatDate(iso: string) {
  return dateFormat.format(new Date(iso));
}

export function formatDateTime(iso: string) {
  return `${dateTimeFormat.format(new Date(iso))} UTC`;
}
