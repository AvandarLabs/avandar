import { VideoCssValues } from "../../../videoTheme/VideoCssValues/VideoCssValues";
import css from "./ContinuitySceneStatus.module.css";
import type { ContinuityPlan } from "../../continuitySchema/continuitySchema";
import type { useContinuityScene } from "../useContinuityScene";
import type { CSSProperties, ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useContinuityScene>,
  "evidenceChip" | "bar" | "duration"
> & { plan: ContinuityPlan; frame: number };
/** Bounds the badges to their authored rail, or leaves the shared row. */
function _getRailProps(rail: ContinuityPlan["evidenceRail"]): {
  className: string;
  style?: CSSProperties;
} {
  if (!rail) {
    return { className: css.continuitySceneStatusEvidence };
  }
  const { x, y, width, height } = rail;
  return {
    className: `${css.continuitySceneStatusEvidence} ${css.continuitySceneStatusRail}`,
    style: { height, left: x, top: y, width },
  };
}
/**
 * Present evidence labels and timeline progress without altering stage layout.
 */
export function ContinuitySceneStatus({
  plan,
  frame,
  evidenceChip,
  bar,
  duration,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <div {..._getRailProps(plan.evidenceRail)}>
        <span style={evidenceChip}>{plan.evidence}</span>
        <span style={evidenceChip}>{plan.title}</span>
      </div>
      <div
        className={css.continuitySceneStatusProgress}
        style={{
          width: `${Math.min(1, frame / (duration - 1)) * 100}%`,
          height: bar.height,
          background: VideoCssValues.makeColorFromAlpha({
            color: bar.paint.color,
            alpha: bar.paint.alpha,
          }),
        }}
      />
    </>
  );
}
