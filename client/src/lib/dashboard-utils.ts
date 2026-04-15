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
} from "./utils";

export function smoothPath(pointStr: string): string {
  const pts = pointStr.trim().split(/\s+/).map(p => {
    const [x, y] = p.split(",").map(Number);
    return { x, y };
  });
  if (pts.length < 2) return "";
  if (pts.length === 2) return `M${pts[0].x},${pts[0].y}L${pts[1].x},${pts[1].y}`;
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(i + 2, pts.length - 1)];
    const t = 0.35;
    const cp1x = p1.x + (p2.x - p0.x) * t / 3;
    const cp1y = p1.y + (p2.y - p0.y) * t / 3;
    const cp2x = p2.x - (p3.x - p1.x) * t / 3;
    const cp2y = p2.y - (p3.y - p1.y) * t / 3;
    d += `C${cp1x},${cp1y},${cp2x},${cp2y},${p2.x},${p2.y}`;
  }
  return d;
}

export function smoothFillPath(pointStr: string, baseY: number, startX?: number, endX?: number): string {
  const pts = pointStr.trim().split(/\s+/).map(p => {
    const [x, y] = p.split(",").map(Number);
    return { x, y };
  });
  if (pts.length < 2) return "";
  const sx = startX ?? pts[0].x;
  const ex = endX ?? pts[pts.length - 1].x;
  let d = `M${sx},${baseY}L${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(i + 2, pts.length - 1)];
    const t = 0.35;
    const cp1x = p1.x + (p2.x - p0.x) * t / 3;
    const cp1y = p1.y + (p2.y - p0.y) * t / 3;
    const cp2x = p2.x - (p3.x - p1.x) * t / 3;
    const cp2y = p2.y - (p3.y - p1.y) * t / 3;
    d += `C${cp1x},${cp1y},${cp2x},${cp2y},${p2.x},${p2.y}`;
  }
  d += `L${ex},${baseY}Z`;
  return d;
}
