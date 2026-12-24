import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { CapabilityColumn } from "../CapabilityColumn";
import { SETUP_END, TABLE_CUE } from "../capabilitySchedule";
import { useCapabilityFade } from "../useCapabilityFade";
import { useGridStrokeWidth } from "../useGridStrokeWidth";
import { CapabilityRowRules } from "./CapabilityRowRules/CapabilityRowRules";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../CapabilityMatrix.schema";
import type { ReactNode } from "react";

type CapabilityPanelGeometry = {
  x: number;
  y: number;
  width: number;
  height: number;
  rx: ReturnType<
    ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>["corner"]
  >;
};

type Props = {
  frame: number;
  panel: CapabilityPanelGeometry;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  input: Input;
  height: number;
};

/** Renders the options layer with authored geometry. */
export function CapabilityGridOptionsLayer({
  frame,
  panel,
  tokens,
  input,
  height,
}: Readonly<Props>): ReactNode {
  const gridStrokeWidth = useGridStrokeWidth();
  const opacity = useCapabilityFade({
    frame,
    cue: TABLE_CUE,
    end: SETUP_END,
    length: "hero",
  });
  return (
    <g opacity={opacity}>
      <SteadyRect
        {...panel}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
        strokeWidth={gridStrokeWidth}
      />
      {input.options.map((option, index) => {
        return (
          <CapabilityColumn
            key={option.id}
            {...{ option, index, height }}
            columnWidth={606 / input.options.length}
            isFocused={
              input.focus.kind === "column" && input.focus.id === option.id
            }
          />
        );
      })}
      <CapabilityRowRules tokens={tokens} input={input} />
    </g>
  );
}
