import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RulerPiece } from "./RulerPiece";
import type { AreaPaint } from "../useShelterPaints";
import type { AreaShare } from "./getAreaShares";
import type { ReactNode } from "react";

type Props = {
  share: AreaShare;
  frame: number;
  /** The length it adds to the ruler. */
  width: number;
  rulerTop: number;
  strokeWidth: number;
  paint: AreaPaint;
};

/** Shares that travel side by side stay this far inside their length. */
const INSET = 1.5;

/** The area of one tile on its way to the ruler, on the ruler's scale. */
export function MovingShare({
  share: { id, start, slotX, leaves, lands },
  frame,
  width,
  rulerTop,
  strokeWidth,
  paint,
}: Readonly<Props>): ReactNode {
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  const progress = getSteadyProgress({
    frame,
    from: leaves,
    to: lands,
    easing,
  });
  const inset = INSET * (1 - progress);
  return (
    <CueFadeIn
      data-area-share={id}
      frame={frame}
      cue={leaves}
      last={lands}
      step="press"
    >
      <RulerPiece
        x={start.x + (slotX - start.x) * progress + inset}
        y={start.y + (rulerTop - start.y) * progress}
        width={width - 2 * inset}
        {...{ strokeWidth, paint }}
      />
    </CueFadeIn>
  );
}
