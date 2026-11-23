import { Motion } from "../../../motion";
import { getGridGeometry } from "./getGridGeometry";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./SpatialGridBinning.schema";
/** Data for CountToken. */
type CountTokenResult = {
  index: number;
  cell: number;
  progress: number;
  sourceX: number;
  sourceY: number;
};
type CountToken = Input["points"][number] & CountTokenResult;
const COUNT_AT = 51;
const COUNT_FRAMES = 37;
type CellCount = {
  index: number;
  column: number;
  row: number;
  count: number;
  arrived: number;
};
type GridSceneArgs = Readonly<{
  input: Input;
  frame: number;
  motion: Pick<VideoMotion, "ramp" | "scale" | "travel" | "stagger">;
}>;
/**
 * Assign each observation once, then move its token to a distinct ledger slot.
 */
export function makeGridSceneFromInputAndFrame({
  input,
  frame,
  motion,
}: GridSceneArgs): {
  points: CountToken[];
  cells: CellCount[];
} {
  const geometry = getGridGeometry(input);
  const points = geometry.points.map((point) => {
    const progress = motion.ramp(
      frame,
      COUNT_AT + point.index * motion.stagger.list,
      motion.scale(COUNT_FRAMES),
      motion.travel.easing,
    );
    return {
      ...point,
      progress,
      x: Motion.mix({ t: progress, from: point.sourceX, to: point.targetX }),
      y: Motion.mix({ t: progress, from: point.sourceY, to: point.targetY }),
    };
  });
  const cells = geometry.cells.map((cell) => {
    return {
      ...cell,
      arrived: points.filter((point) => {
        return point.cell === cell.index && point.progress === 1;
      }).length,
    };
  });
  return { points, cells };
}
