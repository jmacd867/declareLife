import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatTimestamp(ts: string): string {
  return new Date(ts).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function confidenceColor(confidence: number): string {
  if (confidence >= 0.8) return "text-green-accent";
  if (confidence >= 0.6) return "text-amber-accent";
  return "text-red-accent";
}
