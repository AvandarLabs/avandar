import type {
  CategoryAxisLayout,
  LayoutContext,
} from "@/lib/ui/viz/axis/categoryAxis/CategoryAxisLayout.types";

/**
 * The distance between two neighboring ticks, in px. A chart with one tick
 * counts as one slot as wide as the plot.
 *
 * `_makeFlatLayout` and `_getEveryNth` use it to space visible labels.
 * `_getLengthsToEdge` uses it to find where each slanted label starts.
 */
export function getSlotWidthFromLayoutContext({
  context,
  padding,
}: Readonly<{
  context: LayoutContext;
  padding: CategoryAxisLayout["padding"];
}>): number {
  const { geometry, labels, slotType } = context;
  const innerWidth = geometry.plotWidth - padding.left - padding.right;
  return slotType === "band"
    ? innerWidth / labels.length
    : innerWidth / Math.max(1, labels.length - 1);
}
