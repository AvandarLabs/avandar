import { useMemo } from "react";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HILL_SLANT } from "./sedimentScene/getHillYFromX";
import {
  getSedimentLaneFromPaint,
  type LinePaint,
  type SedimentLane,
} from "./sedimentScene/getSedimentLaneFromPaint";
import {
  getSedimentSceneFromFrame,
  type SedimentScene,
} from "./sedimentScene/getSedimentSceneFromFrame";
import { getSedimentScheduleFromMotion } from "./sedimentScene/getSedimentScheduleFromMotion";
import { useSedimentStrokes, type SedimentStrokes } from "./useSedimentStrokes";
import type { Input } from "./ContourSedimentRetention.schema";

/** How far `SteadyShape` lets a hand-drawn line stray from its edge. */
const HAND_DRAWN_STRAY = 1.5;

/** How far the scene's own lines ink past their edges under one theme. */
function _getLinePaintFromStrokes({
  strokes: { hill, treatment, exit, sediment },
  isHandDrawn,
}: Readonly<{ strokes: SedimentStrokes; isHandDrawn: boolean }>): LinePaint {
  const stray = isHandDrawn ? HAND_DRAWN_STRAY : 0;
  return {
    hill: (hill / 2 + stray) * HILL_SLANT,
    treatment: treatment / 2 + stray,
    exit: exit / 2 + stray,
    sediment: sediment / 2 + stray,
  };
}

/**
 * The picture at one frame and the lane its sediment follows, for
 * `ContourSedimentRetention` to hand to the hill, the treatment, the steward
 * and the amounts.
 */
export function useSedimentScene({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): {
  scene: SedimentScene;
  lane: SedimentLane;
} {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokes = useSedimentStrokes();
  const isHandDrawn = sketch.shape.roughness !== 0;
  const paint = useMemo(() => {
    return _getLinePaintFromStrokes({ strokes, isHandDrawn });
  }, [strokes, isHandDrawn]);
  const schedule = useMemo(() => {
    return getSedimentScheduleFromMotion(motion);
  }, [motion]);
  const lane = useMemo(() => {
    return getSedimentLaneFromPaint(paint);
  }, [paint]);
  const { sediment } = input;
  return {
    scene: getSedimentSceneFromFrame({ frame, sediment, schedule, paint }),
    lane,
  };
}
