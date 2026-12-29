import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getMovableLabelLayout } from "./getMovableLabelLayout";

/**
 * How far the last baseline of the longest text is under its first one, for
 * texts that take turns in one room or stand beside each other. What stands
 * under them then keeps its place.
 */
export function getLabelRise({
  texts,
  ...label
}: Readonly<
  Omit<Parameters<typeof getMovableLabelLayout>[0], "text"> & {
    texts: readonly string[];
  }
>): number {
  const rises = texts.map((text) => {
    const layout = getMovableLabelLayout({ ...label, text });
    return layout ? getLastBaselineRise(layout) : 0;
  });
  return Math.max(0, ...rises);
}
