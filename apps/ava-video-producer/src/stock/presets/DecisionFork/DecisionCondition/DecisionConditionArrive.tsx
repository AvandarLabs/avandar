import { Arrive } from "../../../graphics-common/Arrive/Arrive";
import { StockRect } from "../../../primitives/StockRect";
import { ARRIVE_CUE } from "../DecisionFork.constants";
import { ForkLabel } from "../ForkLabel/ForkLabel";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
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
  const box = { x: options.x - 96, y: 302, width: 192, height: 72 };
  const strokeWidth = options.scales.stroke(options.style.conditionStrokeWidth);
  const radius = options.scales.corner(options.style.conditionRadius);
  return (
    <Arrive frame={options.frame} at={ARRIVE_CUE} index={options.index}>
      <StockRect {...box} rx={radius} fill={options.color.ground} />
      <ForkLabel
        text={options.branch.condition}
        x={options.x}
        y={321}
        fit={{
          slotId: `branches.${options.index}.condition`,
          fieldPath: ["branches", options.index, "condition"],
          // Classic conditions skip card geometry checks and retain wrapping.
          classicValidation: { policy: "unbounded", allowParagraphs: true },
          container: {
            left: box.x,
            top: box.y,
            width: box.width,
            height: box.height,
            radius,
            stroke: strokeWidth / 2,
          },
        }}
      />
      <StockRect
        {...box}
        rx={radius}
        fill="none"
        stroke={options.accent}
        strokeOpacity={options.selected}
        strokeWidth={strokeWidth}
      />
    </Arrive>
  );
}
