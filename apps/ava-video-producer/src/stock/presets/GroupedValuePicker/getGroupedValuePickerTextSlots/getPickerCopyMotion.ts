import { propEq } from "@avandar/utils";
import {
  getMotionEasingProgressFromTheme,
  getMotionRampEndFrameFromTheme,
} from "../../../primitives/getMotionEasingProgressFromTheme";
import { getPickerDestinationsFromInput } from "../getPickerDestinationsFromInput";
import { BOX_HALF_STROKE } from "../GroupedValuePickerTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { PickerValueGroup } from "../getPickerGroupsFromInput";
import type { Input } from "../GroupedValuePicker.schema";

const DEPART_CUE = 56;
const DEPART_FRAMES = 14;
const CROSS_CUE = 70;
const CROSS_FRAMES = 10;
const ARRIVE_CUE = 80;
const ARRIVE_FRAMES = 12;

type PickerCopyBox = {
  index: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
};

/** Motion waypoints for one moving value copy card. */
export type PickerCopyWaypoints = {
  index: number;
  sourceX: number;
  sourceY: number;
  stagingY: number;
  destX: number;
  destY: number;
  cardWidth: number;
  cardHeight: number;
};

/**
 * Returns the waypoints and card dimensions for every active moving copy in
 * `getGroupedValuePickerTextSlots`.
 */
export function getPickerCopyWaypoints(
  input: Readonly<Input>,
  groups: readonly PickerValueGroup[],
): PickerCopyWaypoints[] {
  if (!input.showCalculation) {
    return [];
  }
  const isMode = input.rule === "most-frequent";
  const destinations = getPickerDestinationsFromInput({ input, groups });
  return destinations.map((destination) => {
    const observation = input.observations[destination.index];
    const isNull = observation.value === null;
    const laneRank =
      isMode && groups.length > 3
        ? [...destinations]
            .sort((first, second) => {
              return first.y - second.y || first.index - second.index;
            })
            .findIndex(propEq("index", destination.index))
        : destination.index;
    return {
      index: destination.index,
      sourceX: isNull
        ? 168 + destination.index * 144
        : 56 + destination.index * 144,
      sourceY: isNull ? 180 : 224,
      stagingY: 330 + laneRank * 36,
      destX: destination.x,
      destY: destination.y,
      cardWidth: isNull ? 20 : 134,
      cardHeight: isNull ? 18 : 34,
    };
  });
}

/**
 * Samples every active moving value copy card's outer stroke-expanded bounding
 * box at one frame without importing `src/motion`.
 */
export function getPickerCopyBoxesAtFrame(
  waypoints: readonly PickerCopyWaypoints[],
  frame: number,
  theme: ResolvedVideoTheme,
): PickerCopyBox[] {
  const departure = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: DEPART_CUE,
    authoredFrames: DEPART_FRAMES,
  });
  const horizontal = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: CROSS_CUE,
    authoredFrames: CROSS_FRAMES,
  });
  const arrival = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: ARRIVE_CUE,
    authoredFrames: ARRIVE_FRAMES,
  });
  return waypoints.map((item) => {
    const x = item.sourceX + (item.destX - item.sourceX) * horizontal;
    const y =
      item.sourceY +
      (item.stagingY - item.sourceY) * departure +
      (item.destY - item.stagingY) * arrival;
    return {
      index: item.index,
      left: x - 3 - BOX_HALF_STROKE,
      right: x - 3 + item.cardWidth + BOX_HALF_STROKE,
      top: y - 14 - BOX_HALF_STROKE,
      bottom: y - 14 + item.cardHeight + BOX_HALF_STROKE,
    };
  });
}

/** Returns integer frame numbers spanning `[startFrame, endFrame]`. */
export function getPickerFrameRange(
  startFrame: number,
  endFrame: number,
): number[] {
  if (endFrame < startFrame) {
    return [];
  }
  return Array.from(
    { length: endFrame - startFrame + 1 },
    (_unused, offset) => {
      return startFrame + offset;
    },
  );
}

/** Returns the final frame when departure finishes under the theme's tempo. */
export function getPickerDepartureEndFrame(theme: ResolvedVideoTheme): number {
  return getMotionRampEndFrameFromTheme({
    theme,
    startFrame: DEPART_CUE,
    authoredFrames: DEPART_FRAMES,
  });
}

/** Returns the final frame when arrival finishes under the theme's tempo. */
export function getPickerArrivalEndFrame(theme: ResolvedVideoTheme): number {
  return getMotionRampEndFrameFromTheme({
    theme,
    startFrame: ARRIVE_CUE,
    authoredFrames: ARRIVE_FRAMES,
  });
}
