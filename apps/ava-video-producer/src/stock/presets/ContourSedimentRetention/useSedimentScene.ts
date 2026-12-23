import { useMemo } from "react";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HILL_GRADIENT } from "./sedimentScene/getHillYFromX";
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
import type { Input } from "./ContourSedimentRetention.schema";

/** How far `SteadyShape` lets a hand-drawn line stray from its edge. */
const HAND_DRAWN_STRAY = 1.5;

/** How far the scene's own lines ink past their edges under one theme. */
function _getLinePaintFromTokens({
  tokens: { stroke, sketch },
  scales,
}: Readonly<{
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
}>): LinePaint {
  const stray = sketch.shape.roughness === 0 ? 0 : HAND_DRAWN_STRAY;
  const hill = scales.stroke(stroke.default) / 2 + stray;
  return {
    // A slanted line inks more straight up than across.
    hill: hill * Math.hypot(1, HILL_GRADIENT),
    treatment: scales.stroke(stroke.outline) / 2 + stray,
    exit: scales.stroke(stroke.hairline) / 2 + stray,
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
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const paint = useMemo(() => {
    return _getLinePaintFromTokens({ tokens, scales });
  }, [tokens, scales]);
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
