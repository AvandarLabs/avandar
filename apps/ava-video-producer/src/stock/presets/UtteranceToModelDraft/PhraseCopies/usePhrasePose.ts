import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress";
import { getRoutePointFromProgress } from "../../../primitives/RoutePath/getRoutePointFromProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCardRooms } from "../DraftModel/getCardRooms";
import { getTransfer } from "../draftSchedule";
import { getPhraseWay } from "./getPhraseWay";
import type { Point } from "../draftLayout";
import type { DraftItem } from "../getDraftItems";
import type { PlacedPhrasePart } from "../getPhrasePositionsFromSentenceParts";
import type { DraftType } from "../useDraftType";
import type { Input } from "../UtteranceToModelDraft.schema";

/** The most frames a phrase takes to show. */
const APPEAR_FRAMES = 2;
/** The width of the stage, which routes are given as shares of. */
const STAGE_WIDTH = 960;

type UsePhrasePoseOptions = {
  frame: number;
  input: Input;
  item: DraftItem;
  parts: readonly PlacedPhrasePart[];
  partIndex: number;
  type: DraftType;
};

/**
 * Where a phrase is and how solid. It is on its way for all of its time under
 * every theme, so that it comes down on the frame its card takes over.
 */
export function usePhrasePose({
  frame,
  input,
  item,
  parts,
  partIndex,
  type,
}: Readonly<UsePhrasePoseOptions>): { point: Point; opacity: number } {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const style = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { cue, land } = getTransfer(item);
  const { y: baseline } = getCardRooms({ input, item, type, style }).label;
  const way = getPhraseWay({
    ...{ input, item, parts, baseline },
    part: parts[partIndex],
  });
  const point = getRoutePointFromProgress({
    points: way.map(({ x, y }) => {
      return { x: x / STAGE_WIDTH, y: y / STAGE_WIDTH };
    }),
    progress: getCueProgress({
      ...{ frame, cue, frames: land - cue, last: land },
      easing: motion.travel.easing,
    }),
  });
  return {
    point: { x: point.x * STAGE_WIDTH, y: point.y * STAGE_WIDTH },
    opacity: getCueProgress({
      ...{ frame, cue, frames: motion.scale(APPEAR_FRAMES) },
      last: cue + APPEAR_FRAMES,
      easing: motion.reveal.easing,
    }),
  };
}
