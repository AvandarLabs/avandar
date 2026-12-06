import { StockRect } from "../../../primitives/StockRect";
import { PlannerCardLabel } from "./PlannerCardLabel";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../SchemaPlanLocalExecution.schema";
import type { ReactNode } from "react";

type ParentProps = {
  input: Input;
  frame: number;
  accent: string;
};

type Props = {
  input: Readonly<ParentProps>["input"];
  frame: Readonly<ParentProps>["frame"];
  accent: Readonly<ParentProps>["accent"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  inboundX: number;
};

/** Renders the planner exchange inbound in authored paint order. */
export function PlannerExchangeInbound(options: Readonly<Props>): ReactNode {
  const pose = { x: options.inboundX, y: 108 };
  const container = {
    left: pose.x,
    top: pose.y,
    width: 280,
    height: 90,
    radius: options.scales.corner(6),
    stroke: 0.5,
  };
  return (
    <g
      data-inbound="true"
      opacity={options.frame >= 56 ? 1 : 0}
      transform={`translate(${options.inboundX} 108)`}
    >
      <StockRect
        width={280}
        height={90}
        rx={options.scales.corner(6)}
        fill={options.tokens.color.surface}
        stroke={options.accent}
      />
      <g>
        <PlannerCardLabel
          pose={pose}
          container={container}
          slotId="inbound.request.planLabel"
          fieldPath={["request", "planLabel"]}
          text={options.input.request.planLabel}
          x={12}
          y={22}
          width={256}
          labelSize={16}
          maxLines={4}
        />
      </g>
    </g>
  );
}
