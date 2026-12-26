import { Motion } from "../../../motion";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  GATE_FROM,
  GATE_TO,
  getCueFadeProgress,
} from "./DecisionFork.constants";
import { GATE_Y } from "./decisionRouteHelpers/decisionRouteHelpers";
import type { Props as BranchProps } from "./DecisionBranch";
import type { ReactNode } from "react";

type Props = Pick<
  BranchProps,
  "branch" | "x" | "railX" | "frame" | "isSelected"
>;

/** Canvas units between the closure bar and the X beside it. */
const GATE_MARK_GAP = 4;

function _getGatePath({
  railX,
  columnX,
  spread,
  fullSpread,
}: Readonly<{
  railX: number;
  columnX: number;
  spread: number;
  fullSpread: number;
}>): string {
  const side = columnX >= railX ? 1 : -1;
  const markX = railX + side * (fullSpread + GATE_MARK_GAP + fullSpread);
  return [
    `M${railX - spread} ${GATE_Y} L${railX + spread} ${GATE_Y}`,
    `M${markX - spread} ${GATE_Y - spread} L${markX + spread} ${GATE_Y + spread}`,
    `M${markX + spread} ${GATE_Y - spread} L${markX - spread} ${GATE_Y + spread}`,
  ].join(" ");
}

/** Untaken alternatives close on one line before the marker leaves. */
export function DecisionGate({
  branch,
  x,
  railX,
  frame,
  isSelected,
}: Readonly<Props>): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "DecisionFork",
    props: {},
  });
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const closed = isSelected
    ? 0
    : getCueFadeProgress({
        frame,
        from: GATE_FROM,
        duration: motion.sheet,
        finishBy: GATE_TO,
        easing: motion.reveal.easing,
      });
  const spread = Motion.mix({ t: closed, from: 0, to: style.gateSpread });
  return (
    <g
      opacity={closed}
      stroke={color.inactive}
      strokeWidth={scales.stroke(style.gateWidth)}
      data-closed-gate={branch.id}
    >
      <path
        d={_getGatePath({
          railX,
          columnX: x,
          spread,
          fullSpread: style.gateSpread,
        })}
      />
    </g>
  );
}
