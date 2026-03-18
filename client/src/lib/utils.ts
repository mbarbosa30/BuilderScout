import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export {
  timeAgo,
  formatTimestamp,
  useDebounce,
  formatUsd,
  formatPrice,
  scoreColor,
  tractionLevelColor,
  activityStatusColor,
  formatNumber,
  formatDaysAgo,
  EVENT_TYPE_CONFIG,
  getEventConfig,
  formatEventDate,
  VERIFICATION_METHOD_LABELS,
  ANALYTICS_COLORS,
  ANALYTICS_CHART_BG,
  ARCHETYPE_COLORS,
  formatAnalyticsNum,
  formatShortDate,
} from "./dashboard-utils";
