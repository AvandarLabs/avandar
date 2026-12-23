import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CONTACT_FRAMES,
  MERGE,
  SOURCE_STEP,
  SOURCE_WIDTH,
  TRAVEL_FROM,
} from "./SourceMerge.constants";
import type { Point } from "../../graphics-common/graphicCommon.types";

/** One source's edge endpoints and contact timing for this frame. */
export type SourceTravelGeometry = Readonly<{
  from: Point;
  port: Point;
  contact: number;
  progress: number;
}>;

/** Share of the route already painted on the frame travel launches. */
const LAUNCH_SHARE = 0.04;

/** One source's port on the hub rim and its contact progress this frame. */
export function useSourceTravel({
  index,
  count,
  frame,
}: Readonly<{
  index: number;
  count: number;
  frame: number;
}>): SourceTravelGeometry {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SourceMerge",
    props: {},
  });
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { layout } = GraphicThemeHooks.useGraphicTokens();
  const centerY = MERGE.y + (index - (count - 1) / 2) * SOURCE_STEP;
  const from = { x: layout.graphic.margin + SOURCE_WIDTH, y: centerY };
  const distance = Math.hypot(from.x - MERGE.x, from.y - MERGE.y);
  // A margin can put a centered card edge on the hub center; its port then
  // sits on the rim the card approaches from, instead of dividing by zero.
  const direction =
    distance > 0
      ? { x: (from.x - MERGE.x) / distance, y: (from.y - MERGE.y) / distance }
      : { x: -1, y: 0 };
  const port = {
    x: MERGE.x + direction.x * style.mergeRadius,
    y: MERGE.y + direction.y * style.mergeRadius,
  };
  const contact = CONTACT_FRAMES[index] ?? CONTACT_FRAMES.at(-1)!;
  const traveled = getSteadyProgress({
    frame,
    from: TRAVEL_FROM,
    to: contact,
    easing: motion.travel.easing,
  });
  const progress =
    frame < TRAVEL_FROM ? 0 : LAUNCH_SHARE + (1 - LAUNCH_SHARE) * traveled;
  return { from, port, contact, progress };
}
