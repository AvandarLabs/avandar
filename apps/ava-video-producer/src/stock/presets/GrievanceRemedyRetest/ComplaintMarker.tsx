import { SketchedShape } from "../../primitives/SketchedShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Point } from "./remedyLayout.constants";
import type { ReactNode } from "react";

type Props = {
  place: Point;
  /** Whether the resident has accepted the remedy. */
  isSolved: boolean;
  accent: string;
};

/**
 * The resident's complaint, beside the words for it. It stays there as a
 * record, and steps back once the resident has accepted the remedy.
 */
export function ComplaintMarker({
  place: { x, y },
  isSolved,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const line = {
    profile: sketch.shape,
    stroke: isSolved ? quiet : color.highlight,
    strokeWidth,
    fill: "none",
  };
  return (
    <g data-complaint-marker="retained">
      <SketchedShape
        {...line}
        shape={{ kind: "circle", cx: x, cy: y, r: 13 }}
      />
      <SketchedShape
        {...line}
        shape={{
          kind: "path",
          d: `M${x} ${y - 6} V${y + 1} M${x} ${y + 5.5} V${y + 6.5}`,
        }}
      />
    </g>
  );
}
