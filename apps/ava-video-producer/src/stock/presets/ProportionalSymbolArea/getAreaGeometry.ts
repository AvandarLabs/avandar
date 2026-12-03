import type { Input } from "./ProportionalSymbolArea.schema";
/**
 * Shared site geometry for AreaSite, SiteSymbol, AreaTile and
 * getProportionalSymbolAreaTextSlots.
 */
export function getAreaSiteGeometry(
  site: Input["sites"][number],
  areaPerUnit: number,
): Readonly<{
  x: number;
  y: number;
  radius: number;
  side: number;
  columns: number;
  rows: number;
}> {
  const columns = Math.ceil(Math.sqrt(site.value));
  return {
    x: 48 + site.x * 4,
    y: 148 + site.y * 4,
    radius: Math.sqrt((site.value * areaPerUnit) / Math.PI),
    side: Math.sqrt(areaPerUnit),
    columns,
    rows: Math.ceil(site.value / columns),
  };
}
/**
 * Shared unit circle for useAreaLegendPresentation and
 * getProportionalSymbolAreaTextSlots.
 */
export function getAreaReferenceGeometry(
  areaPerUnit: number,
): Readonly<{ x: number; y: number; radius: number }> {
  return { x: 546, y: 466, radius: Math.sqrt(areaPerUnit / Math.PI) };
}
