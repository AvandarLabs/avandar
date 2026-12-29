import { cacheByOwnerAndContent } from "../../../caching/cacheByOwnerAndContent/cacheByOwnerAndContent";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ONE_LINE, TOKEN_RADIUS } from "../gridPlaces.constants";
import { makeGridSceneFromInputAndFrame } from "./makeGridSceneFromInputAndFrame";
import { getTokenPlan } from "./tokenPlan/getTokenPlan";
import { useGridPaint } from "./useGridPaint";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../SpatialGridBinning.schema";
import type { GridScene } from "./makeGridSceneFromInputAndFrame";
import type { GridPaint } from "./useGridPaint";

/** What is counted on a frame, and how the theme draws it. */
export type DrawnGridScene = GridScene & {
  paint: GridPaint;
  /** The size of the numbers of points, in tokens and in lists. */
  keySize: FitTextSize;
};

type Easing = (progress: number) => number;

/** Finding ways that keep apart takes a search, so a clip has one plan. */
const getPlan = cacheByOwnerAndContent((easing: Easing, input: Input) => {
  return getTokenPlan({ input, easing });
});

/** What the graphic shows on a frame under the surrounding theme. */
export function useGridScene({
  input,
  frame,
  accent,
}: Readonly<{
  input: Input;
  frame: number;
  accent: string;
}>): DrawnGridScene {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const paint = useGridPaint(accent);
  const { fontSize: keySize } = useRoomyType({
    step: "3xs",
    rooms: [
      {
        text: String(input.points.length),
        width: 2 * TOKEN_RADIUS - 4,
        maxLines: ONE_LINE,
        y: 0,
        bottom: 3,
      },
    ],
  });
  const { easing } = motion.travel;
  const plan = getPlan(easing, input);
  const scene = makeGridSceneFromInputAndFrame({ input, frame, plan });
  return { ...scene, paint, keySize };
}
