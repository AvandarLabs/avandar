import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getEdgeX, TAB } from "./capacityPlaceHelpers";
import { CAPACITY_CUES, getSeatingSpan } from "./getSeatingSpan";
import type { Input } from "./WorkspaceCapacityExtension.schema";

/** What a frame shows of the workspace. */
export type CapacityState = {
  /** The choice can be read. */
  isChosen: boolean;
  /** The limit that holds. */
  allowance: "currentAllowance" | "expandedAllowance";
  /** Where the right edge of the tray is. */
  edgeX: number;
  /** How many places the tray has, some of them still behind its edge. */
  numPlaces: number;
  /** Each tab that asked for a place, in its order. */
  requests: ReadonlyArray<{ y: number; isSeated: boolean }>;
};

/** Frames the edge takes to move out, before the theme's tempo. */
const EXTEND_FRAMES = 20;

/**
 * The workspace on a frame. The edge comes first, then the limit, and only
 * then the waiting tabs. Without more capacity nothing moves.
 */
export function useCapacityState({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): CapacityState {
  const { scale, travel } = GraphicThemeHooks.useGraphicMotion();
  const { currentAllowance, expandedAllowance } = input.allowances;
  const { chosen, extended, limit } = CAPACITY_CUES;
  const isExpanding = input.choice.decision === "expand";
  const getProgress = (span: Readonly<{ from: number; to: number }>) => {
    return isExpanding
      ? getSteadyProgress({ frame, ...span, easing: travel.easing })
      : 0;
  };
  const numWaiting = input.requestedResources.length;
  return {
    isChosen: frame >= chosen,
    allowance:
      isExpanding && frame >= limit ? "expandedAllowance" : "currentAllowance",
    edgeX: Motion.mix({
      t: getProgress({
        from: Math.max(chosen, extended - scale(EXTEND_FRAMES)),
        to: extended,
      }),
      from: getEdgeX(currentAllowance.limit),
      to: getEdgeX(expandedAllowance.limit),
    }),
    numPlaces: (isExpanding ? expandedAllowance : currentAllowance).limit,
    requests: input.requestedResources.map((_, index) => {
      const span = getSeatingSpan({ index, numWaiting });
      return {
        y: Motion.mix({
          t: getProgress(span),
          from: TAB.waitingY,
          to: TAB.seatedY,
        }),
        isSeated: isExpanding && frame >= span.to,
      };
    }),
  };
}
