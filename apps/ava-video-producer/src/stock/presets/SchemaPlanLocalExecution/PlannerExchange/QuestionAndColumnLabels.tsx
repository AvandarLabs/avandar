import { StockRect } from "../../../primitives/StockRect";
import { PlannerCardLabel } from "./PlannerCardLabel";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../SchemaPlanLocalExecution.schema";
import type { ReactNode } from "react";

const COLUMN_LABELS = [
  { field: "category", x: 12 },
  { field: "measure", x: 146 },
] as const;
const COLUMN_TEXT_LAYOUT = { y: 120, width: 122, labelSize: 14, maxLines: 4 };

type ParentProps = {
  input: Input;
  frame: number;
  accent: string;
};

type Props = {
  input: Readonly<ParentProps>["input"];
  pose: { x: number; y: number };
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
};

function _getOutboundContainer({
  pose,
  radius,
}: Readonly<{ pose: Props["pose"]; radius: number }>) {
  return {
    left: pose.x,
    top: pose.y,
    width: 280,
    height: 186,
    radius,
    stroke: 0.5,
  };
}

/** Renders the question and column labels in authored paint order. */
export function QuestionAndColumnLabels(options: Readonly<Props>): ReactNode {
  const radius = options.scales.corner(options.tokens.corner.cell);
  const container = _getOutboundContainer({ pose: options.pose, radius });
  return (
    <>
      <StockRect
        width={280}
        height={186}
        rx={options.scales.corner(options.tokens.corner.cell)}
        fill={options.tokens.color.elevated}
        stroke={options.tokens.color.highlight}
      />
      <PlannerCardLabel
        pose={options.pose}
        container={container}
        slotId="outbound.request.question"
        fieldPath={["request", "question"]}
        text={options.input.request.question}
        x={12}
        y={22}
        width={256}
        labelSize={14}
        maxLines={5}
      />
      <g>
        {COLUMN_LABELS.map(({ field, x }) => {
          return (
            <PlannerCardLabel
              key={field}
              {...{ x, container }}
              pose={options.pose}
              slotId={"outbound.columns." + field}
              fieldPath={["columns", field]}
              text={options.input.columns[field]}
              {...COLUMN_TEXT_LAYOUT}
            />
          );
        })}
      </g>
    </>
  );
}
