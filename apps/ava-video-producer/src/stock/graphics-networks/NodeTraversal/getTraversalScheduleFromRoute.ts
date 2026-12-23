import {
  FOUR_HOP_DWELL_FRAMES,
  FOUR_HOP_TRAVEL_FRAMES,
  LAST_DOCK_FRAME,
  MIN_DWELL_FRAMES,
  MIN_TRAVEL_FRAMES,
  TRAVEL_WINDOW_START,
} from "./NodeTraversal.constants";
import type { NodeTraversalInput } from "../../presets/NodeTraversal/NodeTraversal.schema";

/** One hop of the walk: when its travel starts and when its dock lands. */
export type TraversalHop = {
  hopIndex: number;
  fromIndex: number;
  toIndex: number;
  travelStartFrame: number;
  /** First frame its nodes and edge have arrived; travel waits for it. */
  readyFrame: number;
  dockFrame: number;
};

type ScheduleOptions = Readonly<{
  nodes: NodeTraversalInput["nodes"];
  route: NodeTraversalInput["route"];
  trim: number;
  /** Per hop, the frame its nodes and edge have arrived by, when known. */
  hopReadyFrames?: readonly number[];
}>;

function _getTrimmedLengths({ nodes, route, trim }: ScheduleOptions): number[] {
  return route.slice(0, -1).map((fromIndex, hopIndex) => {
    const from = nodes[fromIndex];
    const to = nodes[route[hopIndex + 1]];
    return Math.max(0, Math.hypot(to.x - from.x, to.y - from.y) - 2 * trim);
  });
}

function _getSharedExtras({
  lengths,
  extra,
}: Readonly<{ lengths: number[]; extra: number }>): number[] {
  const total = lengths.reduce((sum, length) => {
    return sum + length;
  }, 0);
  const raw = lengths.map((length) => {
    return total > 0 ? (extra * length) / total : extra / lengths.length;
  });
  const extras = raw.map((value) => {
    return Math.floor(value);
  });
  let remainder =
    extra -
    extras.reduce((sum, value) => {
      return sum + value;
    }, 0);
  const order = raw
    .map((value, index) => {
      return { index, fraction: value - Math.floor(value) };
    })
    .sort((left, right) => {
      return right.fraction - left.fraction || left.index - right.index;
    });
  order.forEach(({ index }) => {
    if (remainder > 0) {
      extras[index] += 1;
      remainder -= 1;
    }
  });
  return extras;
}

function _getTravelFrames(lengths: number[]): number[] {
  if (lengths.length === 4) {
    return lengths.map(() => {
      return FOUR_HOP_TRAVEL_FRAMES;
    });
  }
  const dwellTotal = MIN_DWELL_FRAMES * Math.max(0, lengths.length - 1);
  const travelTotal = LAST_DOCK_FRAME - TRAVEL_WINDOW_START - dwellTotal;
  const extra = travelTotal - MIN_TRAVEL_FRAMES * lengths.length;
  const extras = _getSharedExtras({ lengths, extra: Math.max(0, extra) });
  return lengths.map((_, index) => {
    return MIN_TRAVEL_FRAMES + extras[index];
  });
}

/**
 * The dock frame of every hop in the walk, in route occurrence order.
 *
 * `NodeTraversal` reads it to move one marker, grow one trail and append
 * one summary entry, so those three agree on every frame. A four-hop walk
 * keeps its fixed travel and dwell; any other length shares the remaining
 * travel frames by trimmed edge length.
 */
export function getTraversalScheduleFromRoute(
  options: ScheduleOptions,
): TraversalHop[] {
  const lengths = _getTrimmedLengths(options);
  const travels = _getTravelFrames(lengths);
  const dwell = lengths.length === 4 ? FOUR_HOP_DWELL_FRAMES : MIN_DWELL_FRAMES;
  let cursor = TRAVEL_WINDOW_START;
  return travels.map((travel, hopIndex) => {
    const dockFrame = cursor + travel;
    const hop = {
      hopIndex,
      fromIndex: options.route[hopIndex],
      toIndex: options.route[hopIndex + 1],
      travelStartFrame: cursor,
      readyFrame: Math.min(
        dockFrame,
        Math.max(cursor, options.hopReadyFrames?.[hopIndex] ?? 0),
      ),
      dockFrame,
    };
    cursor = dockFrame + dwell;
    return hop;
  });
}
