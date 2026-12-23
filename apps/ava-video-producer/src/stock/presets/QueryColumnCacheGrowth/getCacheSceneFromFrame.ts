import { prop } from "@avandar/utils";
import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getCacheScheduleFromMotion } from "./getCacheScheduleFromMotion";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { CacheSpan } from "./getCacheScheduleFromMotion";
import type { Input } from "./QueryColumnCacheGrowth.schema";

/** Width of one table column in canvas units. */
export const COLUMN_WIDTH = 168;

type Column = Input["columns"][number];

/** Everything one frame of the cache story draws from. */
export type CacheScene = {
  /** The cached columns, in source order. */
  original: Column[];
  /** The columns only the second request needs, in the order they append. */
  missing: Column[];
  /** The columns the table holds now. */
  held: Column[];
  /** How far the first request's route has come, or undefined when away. */
  requestProgress: number | undefined;
  /** How far the second request's route has come, or undefined when away. */
  missingProgress: number | undefined;
  /** The second route has arrived, so its columns wait for their values. */
  isMissingShown: boolean;
  /** The first request has its check. */
  isCovered: boolean;
  /** The missing columns are part of the table. */
  isCommitted: boolean;
  /** Strength of the outline around what was just added, 0 once it rests. */
  addedEmphasis: number;
  /** Current width of the table. */
  width: number;
  /** The width that the text at the table's right edge has to fit within. */
  textWidth: number;
  rowCount: number;
};

/** The columns the cache already holds, and those the second request adds. */
function _getColumnsFromInput(
  input: Input,
): Readonly<{ original: Column[]; additions: Column[] }> {
  const cachedIds = new Set(input.cachedColumnIds);
  const requestedIds = new Set(input.requests[1].columnIds);
  return {
    original: input.columns.filter(({ id }) => {
      return cachedIds.has(id);
    }),
    additions: input.columns.filter(({ id }) => {
      return requestedIds.has(id) && !cachedIds.has(id);
    }),
  };
}

/**
 * Samples the cache story at one frame. The cached columns keep their place
 * and every row stays its own occurrence, while the missing columns wait at
 * the table's end and join it all at once. Read by `QueryColumnCacheGrowth`,
 * which hands it to every part it draws.
 */
export function getCacheSceneFromFrame({
  frame,
  input,
  motion,
}: Readonly<{
  frame: number;
  input: Input;
  motion: Pick<VideoMotion, "scale" | "travel" | "loopFade">;
}>): CacheScene {
  const { request, coveredAt, missing, growth, commitAt, settle } =
    getCacheScheduleFromMotion(motion);
  const easing = getLandingEasingFromCurve(motion.travel.easing);
  const getProgress = (span: CacheSpan): number => {
    return getForwardProgress({ ...span, frame, easing });
  };
  const { original, additions } = _getColumnsFromInput(input);
  const isCommitted = frame >= commitAt;
  const missingProgress =
    frame >= missing.from && !isCommitted ? getProgress(missing) : undefined;
  const getWidth = (numAdded: number): number => {
    return COLUMN_WIDTH * (original.length + numAdded);
  };
  return {
    original,
    missing: additions,
    held: isCommitted ? [...original, ...additions] : original,
    requestProgress:
      frame >= request.from && frame < missing.from
        ? getProgress(request)
        : undefined,
    missingProgress,
    isMissingShown: missingProgress === 1,
    isCovered: frame >= coveredAt,
    isCommitted,
    addedEmphasis: isCommitted ? 1 - getProgress(settle) : 0,
    width: getWidth(additions.length * getProgress(growth)),
    textWidth: getWidth(frame > growth.from ? additions.length : 0),
    rowCount: input.columns[0].cells.length,
  };
}

/** Looks a column up by its place in the authored input. */
export function getColumnIndexFromInput({
  input,
  column,
}: Readonly<{ input: Input; column: Column }>): number {
  return input.columns.map(prop("id")).indexOf(column.id);
}
