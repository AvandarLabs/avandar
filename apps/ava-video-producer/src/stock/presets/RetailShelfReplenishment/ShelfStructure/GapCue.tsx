import { propGt } from "@avandar/utils";
import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SHELF_CUES } from "../shopMotion/shelfScheduleHelpers";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ShopLayout } from "../shopLayout/getShopLayout";
import type { ReactNode } from "react";

type Props = {
  goods: Input["goods"];
  layout: ShopLayout;
  frame: number;
  color: string;
};

/** How far the rim has come in and gone again, from 0 to 1 each. */
function useCueProgress(frame: number): { shown: number; hidden: number } {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return {
    shown: getCueProgress({
      frame,
      cue: SHELF_CUES.gap,
      frames: motion.press.duration,
      last: SHELF_CUES.gapShown,
      easing: motion.reveal.easing,
    }),
    hidden: getCueProgress({
      frame,
      cue: SHELF_CUES.slipPlaced,
      frames: motion.exit.duration,
      last: SHELF_CUES.reachCarrier,
      easing: motion.exit.easing,
    }),
  };
}

/** A rim that marks the first empty place until the retailer has seen it. */
export function GapCue({
  goods,
  layout,
  frame,
  color,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { shown, hidden } = useCueProgress(frame);
  if (frame < SHELF_CUES.gap || hidden >= 1) {
    return null;
  }
  const row = goods.findIndex(propGt("incomingUnits", 0));
  const slot = layout.slots[row][goods[row].openingUnits];
  return (
    <SteadyRect
      data-slot-cue
      x={slot.x - 16}
      y={slot.y - 18.5}
      width={32}
      height={37}
      rx={scales.corner(tokens.corner.chip)}
      fill="none"
      stroke={color}
      strokeWidth={Math.min(3, scales.stroke(tokens.stroke.default))}
      opacity={shown * (1 - hidden)}
    />
  );
}
