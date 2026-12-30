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

type ScheduleOptions = {
  nodes: NodeTraversalInput["nodes"];
  route: NodeTraversalInput["route"];
  trim: number;
  /** Per hop, the frame its nodes and edge have arrived by, when known. */
  hopReadyFrames?: readonly number[];
};

function _getTrimmedLengths({
  nodes,
  route,
  trim,
}: Readonly<ScheduleOptions>): number[] {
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

function _getSharedTravelFrames({
  lengths,
  windowStart,
  dwell,
}: Readonly<{
  lengths: number[];
  windowStart: number;
  dwell: number;
}>): number[] {
  const travelTotal = Math.floor(
    LAST_DOCK_FRAME - windowStart - dwell * Math.max(0, lengths.length - 1),
  );
  const extra = travelTotal - MIN_TRAVEL_FRAMES * lengths.length;
  const extras = _getSharedExtras({ lengths, extra: Math.max(0, extra) });
  return lengths.map((_, index) => {
    return MIN_TRAVEL_FRAMES + extras[index];
  });
}

type PlanOptions = {
  lengths: number[];
  route: ScheduleOptions["route"];
  dwell: number;
  readyAt: (hopIndex: number) => number;
};

function _getAuthoredPlan({
  lengths,
  route,
  dwell,
  readyAt,
}: Readonly<PlanOptions>): TraversalHop[] {
  const travels =
    lengths.length === 4
      ? lengths.map(() => {
          return FOUR_HOP_TRAVEL_FRAMES;
        })
      : _getSharedTravelFrames({
          lengths,
          windowStart: TRAVEL_WINDOW_START,
          dwell,
        });
  let cursor = TRAVEL_WINDOW_START;
  return travels.map((travel, hopIndex) => {
    const dockFrame = cursor + travel;
    const hop = {
      hopIndex,
      fromIndex: route[hopIndex],
      toIndex: route[hopIndex + 1],
      travelStartFrame: cursor,
      readyFrame: Math.max(cursor, readyAt(hopIndex)),
      dockFrame,
    };
    cursor = dockFrame + dwell;
    return hop;
  });
}

function _getLatePlan({
  lengths,
  route,
  dwell,
  readyAt,
}: Readonly<PlanOptions>): TraversalHop[] {
  const windowStart = Math.max(TRAVEL_WINDOW_START, readyAt(0));
  let travels = _getSharedTravelFrames({ lengths, windowStart, dwell });
  const hops: TraversalHop[] = [];
  let cursor = windowStart;
  lengths.forEach((_, hopIndex) => {
    const start = Math.max(cursor, readyAt(hopIndex));
    if (start > cursor) {
      travels = [
        ...travels.slice(0, hopIndex),
        ..._getSharedTravelFrames({
          lengths: lengths.slice(hopIndex),
          windowStart: start,
          dwell,
        }),
      ];
    }
    const dockFrame = start + travels[hopIndex];
    hops.push({
      hopIndex,
      fromIndex: route[hopIndex],
      toIndex: route[hopIndex + 1],
      travelStartFrame: start,
      readyFrame: start,
      dockFrame,
    });
    cursor = dockFrame + dwell;
  });
  return hops;
}

/**
 * The dock frame of every hop in the walk, in route occurrence order.
 * `NodeTraversal` reads it to move one marker, grow one trail and append
 * one summary entry, so those three agree on every frame.
 */
export function getTraversalScheduleFromRoute(
  options: Readonly<ScheduleOptions>,
): TraversalHop[] {
  // A four-hop walk keeps its fixed travel and dwell. Any other length
  // shares the remaining travel frames by trimmed edge length. Travel waits
  // for each hop's ready frame, and the authored docks stand while every hop
  // keeps the minimum travel. When a late hop would fall below it, the window
  // starts again at the first hop's ready frame and what remains is shared
  // the same way, so no hop collapses into a jump and the walk still ends on
  // its last dock frame whenever the minimums fit before it.
  const lengths = _getTrimmedLengths(options);
  if (lengths.length === 0) {
    return [];
  }
  const plan: PlanOptions = {
    lengths,
    route: options.route,
    dwell: lengths.length === 4 ? FOUR_HOP_DWELL_FRAMES : MIN_DWELL_FRAMES,
    readyAt: (hopIndex: number) => {
      return options.hopReadyFrames?.[hopIndex] ?? 0;
    },
  };
  const authored = _getAuthoredPlan(plan);
  const keepsMinimum = authored.every((hop) => {
    return hop.dockFrame - hop.readyFrame >= MIN_TRAVEL_FRAMES;
  });
  return keepsMinimum ? authored : _getLatePlan(plan);
}
