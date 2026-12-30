import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CHECK_CUES } from "../expectationCues.constants";
import { ExpectedOutline } from "./ExpectedOutline";
import { getOutlinePose } from "./getOutlinePose";
import { ObservedFrame } from "./ObservedFrame";
import type { Input } from "../ExpectationOverlayCheck.schema";
import type { CaseState } from "../getCaseState";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  item: Input["tests"][number];
  state: CaseState;
  /** The first baseline of the case. */
  y: number;
  sheetMotion: Input["sheetMotion"];
  accent: string;
};

/** Frames of both moves, at normal tempo. */
const REGISTER_FRAMES = 45;
const PART_FRAMES = 19;

/**
 * The comparison without any words in it: the empty outline of what was
 * expected is laid around the frame of what was observed.
 */
export function OverlayZone({
  frame,
  item,
  state,
  y,
  sheetMotion,
  accent,
}: Readonly<Props>): ReactNode {
  const { scale, travel } = GraphicThemeHooks.useGraphicMotion();
  const { register, registered, part, parted } = CHECK_CUES;
  const { easing } = travel;
  const pose = getOutlinePose({
    sheetMotion,
    state,
    registered: getSteadyProgress({
      frame,
      from: register,
      to: Math.min(register + scale(REGISTER_FRAMES), registered),
      easing,
    }),
    parted: getSteadyProgress({
      frame,
      from: part,
      to: Math.min(part + scale(PART_FRAMES), parted),
      easing,
    }),
  });
  return (
    <>
      <ObservedFrame
        id={item.id}
        isEmpty={state === "unobserved"}
        {...{ y, accent }}
      />
      <ExpectedOutline
        id={item.id}
        isHinge={sheetMotion === "hinge"}
        {...{ pose, y, accent }}
      />
    </>
  );
}
