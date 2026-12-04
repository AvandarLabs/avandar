import { Arrive } from "../../../graphics-common/Arrive/Arrive";
import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DECISION_GEOMETRY, DECISION_TIMING } from "../decisionGeometry";
import { getDecisionCardFit } from "../decisionTextFitHelpers";
import { ForkLabel } from "../ForkLabel/ForkLabel";
import type { Props as BranchProps } from "../DecisionBranch";
import type { ReactNode } from "react";

type ParentProps = Pick<
  BranchProps,
  "branch" | "x" | "frame" | "index" | "accent" | "isSelected"
>;

type Props = {
  branch: Readonly<ParentProps>["branch"];
  x: Readonly<ParentProps>["x"];
  frame: Readonly<ParentProps>["frame"];
  index: Readonly<ParentProps>["index"];
  accent: Readonly<ParentProps>["accent"];
  isSelected: Readonly<ParentProps>["isSelected"];
  style: ReturnType<
    typeof GraphicThemeHooks.useGraphicProps<
      "DecisionFork",
      Record<never, never>
    >
  >;
  color: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["color"];
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  selected: number;
};

/** Renders the decision condition arrive in authored paint order. */
export function DecisionConditionArrive(options: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  return (
    <Arrive
      frame={options.frame}
      at={DECISION_TIMING.conditionArrival}
      index={options.index}
    >
      <StockRect
        x={options.x - DECISION_GEOMETRY.condition.halfWidth}
        y={DECISION_GEOMETRY.condition.top}
        width={DECISION_GEOMETRY.condition.width}
        height={DECISION_GEOMETRY.condition.height}
        rx={options.scales.corner(options.style.conditionRadius)}
        fill={options.color.ground}
      />
      <ForkLabel
        slotId={`branches.${options.index}.condition`}
        fit={getDecisionCardFit({
          theme,
          index: options.index,
          x: options.x,
          isSelected: options.isSelected,
          kind: "condition",
        })}
        text={options.branch.condition}
        x={options.x}
        y={DECISION_GEOMETRY.condition.baseline}
        width={DECISION_GEOMETRY.condition.wrapWidth}
      />
      <StockRect
        x={options.x - DECISION_GEOMETRY.condition.halfWidth}
        y={DECISION_GEOMETRY.condition.top}
        width={DECISION_GEOMETRY.condition.width}
        height={DECISION_GEOMETRY.condition.height}
        rx={options.scales.corner(options.style.conditionRadius)}
        fill="none"
        stroke={options.accent}
        strokeOpacity={options.selected}
        strokeWidth={options.scales.stroke(options.style.conditionStrokeWidth)}
      />
    </Arrive>
  );
}
