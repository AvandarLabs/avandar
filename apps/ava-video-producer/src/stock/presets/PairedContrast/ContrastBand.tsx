import { Motion } from "../../../motion";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  criterionId: string;
  bandTop: number;
  bandBottom: number;
  frame: number;
};
/** Frame the focus band starts expanding across the pair. */
const BAND_START_FRAME = 84;
/** Frames the band takes to expand, settled for the f115 hold. */
const BAND_TRAVEL_FRAMES = 30;
/**
 * The authored focus settles behind the existing pair as one neutral
 * outline in the theme line colour over a quiet wash of the same token,
 * so attention never reads as a verdict on either alternative. The
 * tempo-scaled travel is clamped to the authored length, so the band is
 * fully settled by f115 at every supported tempo.
 */
export function ContrastBand({
  criterionId,
  bandTop,
  bandBottom,
  frame,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const focus = Motion.ramp({
    frame,
    at: BAND_START_FRAME,
    dur: Math.min(motion.scale(BAND_TRAVEL_FRAMES), BAND_TRAVEL_FRAMES),
    easing: motion.travel.easing,
  });
  const width = Motion.mix({
    t: focus,
    from: 168,
    to: 848,
  });
  return (
    <StockRect
      data-comparison-band={criterionId}
      x={480 - width / 2}
      y={bandTop}
      width={width}
      height={bandBottom - bandTop}
      rx={scales.corner(tokens.corner.card)}
      fill={tokens.color.line}
      fillOpacity={scales.wash(tokens.alpha.wash) * focus}
      stroke={tokens.color.line}
      strokeWidth={scales.stroke(tokens.stroke.default)}
      strokeOpacity={focus}
    />
  );
}
