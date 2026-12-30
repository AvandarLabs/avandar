import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useBorderedBox } from "../../../primitives/useBorderedBox";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SELECTION_SLOT } from "../selectionLayout";
import type { ReactNode } from "react";

/**
 * The dash offset that puts a dash, and no gap, in the middle of the slot's
 * upper line, where the link to the criterion ends. A plain box is drawn from
 * the end of its first corner on, a hand-drawn one from the corner itself.
 */
function _getDashOffset({
  dash,
  lead,
}: Readonly<{ dash: readonly number[]; lead: number }>): number {
  const period = dash.reduce((sum, length) => {
    return sum + length;
  }, 0);
  return period > 0 ? dash[0] / 2 - (lead % period) : 0;
}

/** The one empty place that both options take in turn. */
export function SelectionSlot({
  opacity,
}: Readonly<{ opacity: number }>): ReactNode {
  const { color, corner, sketch } = GraphicThemeHooks.useGraphicTokens();
  const dash = GraphicThemeHooks.useGraphicTheme().atomic.dash.spaced;
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const box = useBorderedBox({
    ...SELECTION_SLOT,
    rx: scales.corner(corner.panel),
  });
  const { width, height, rx } = box;
  const radius =
    sketch.box.roughness > 0 ? 0 : Math.min(rx, width / 2, height / 2);
  return (
    <g data-selection-slot="shared">
      <SteadyRect
        {...box}
        fill="none"
        stroke={color.line}
        strokeDasharray={dash.join(" ")}
        strokeDashoffset={_getDashOffset({ dash, lead: width / 2 - radius })}
        opacity={opacity}
      />
    </g>
  );
}
