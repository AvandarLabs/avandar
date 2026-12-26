import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import { LockRequestTile } from "./LockRequestTile";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { ReactNode } from "react";

/** The cue an out-of-order request starts to lift out of its strip on. */
const LIFT_CUE = 53;
/** The cue the request strips start to sort on, once lifted. */
const SORT_CUE = 61;
/** The cue the strips are sorted and the lifted request drops back on. */
const SORTED_CUE = 82;
/** The lifted request pose preserves the cue-to-cue strip sorting. */
function _getRequestPoseFromInputAndFrame({
  input,
  resourceId,
  requestIndex,
  sorting,
  frame,
  travel,
  motion,
}: Readonly<RequestPoseOptions>): RequestPose {
  const canonicalIndex = input.resources.findIndex(propEq("id", resourceId)),
    resource = input.resources[canonicalIndex];
  const x = Motion.mix({
    t: sorting,
    from: 340 + requestIndex * 260,
    to: 340 + canonicalIndex * 260,
  });
  const arc =
    canonicalIndex !== requestIndex && requestIndex === 1
      ? 100 *
        Motion.ramp({
          frame,
          at: LIFT_CUE,
          dur: SORT_CUE - LIFT_CUE,
          easing: travel,
        }) *
        (1 -
          Motion.ramp({
            frame,
            at: SORTED_CUE,
            dur: motion.whip,
            easing: travel,
          }))
      : 0;
  return { resource, canonicalIndex, x, arc };
}
/** The authored requests retain their original SVG tiles and stable keys. */
export function LockRequests(props: Readonly<Props>): ReactNode {
  const { input, operation, index, frame, accent, sorting, y } = props;
  const { travel, motion, tokens, scales } = props;
  return operation.requestedIds.map((resourceId, requestIndex) => {
    const { resource, canonicalIndex, x, arc } =
      _getRequestPoseFromInputAndFrame({
        input,
        resourceId,
        requestIndex,
        sorting,
        frame,
        travel,
        motion,
      });
    return (
      <LockRequestTile
        key={resourceId}
        {...{
          resourceId,
          operation,
          resource,
          canonicalIndex,
          index,
          requestIndex,
          x,
          arc,
          y,
          sorting,
          accent,
          tokens,
          scales,
        }}
      />
    );
  });
}
/** Request strip inputs shared by its pose and literal tile renderers. */
type Props = {
  frame: number;
  input: Input;
  operation: Input["operations"][number];
  index: number;
  accent: string;
  sorting: number;
  y: number;
  travel: ReturnType<
    typeof GraphicThemeHooks.useGraphicMotion
  >["travel"]["easing"];
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
};

type RequestPoseOptions = {
  input: Input;
  resourceId: string;
  requestIndex: number;
  sorting: number;
  frame: number;
  travel: ReturnType<
    typeof GraphicThemeHooks.useGraphicMotion
  >["travel"]["easing"];
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
};
type RequestPose = {
  resource: Input["resources"][number];
  canonicalIndex: number;
  x: number;
  arc: number;
};
