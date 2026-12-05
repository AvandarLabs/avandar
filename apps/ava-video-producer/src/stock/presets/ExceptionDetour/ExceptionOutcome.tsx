import { FitText } from "../../primitives/FitText/FitText";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./ExceptionDetour.schema";
import type { ReactNode } from "react";
/** Inputs for ExceptionOutcome. */
type Props = { input: Input; targetY: number; accent: string };
/** A separate destination contains the authored exceptional outcome. */
export function ExceptionOutcome({
  input,
  targetY,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const radius = scales.corner(tokens.corner.card);
  const fit = _getOutcomeFit(
    targetY,
    radius,
    Boolean(tokens.sketch.box.roughness),
  );
  const { container } = fit;
  return (
    <>
      <StockRect
        x={container.left}
        y={container.top}
        width={container.width}
        height={container.height}
        rx={radius}
        stroke={accent}
        fill={tokens.color.surface}
      />
      <g data-exception-outcome="true">
        <FitText
          fit={fit}
          text={input.exception.outcome}
          x={800}
          y={targetY - 16}
          width={194}
          fontSize={18}
          maxLines={4}
          anchor="middle"
          breakLongWords
          normalizeWhitespace
        />
      </g>
    </>
  );
}

function _getOutcomeFit(targetY: number, radius: number, hasRoughBox: boolean) {
  const container = {
    left: 690,
    top: targetY - 46,
    width: 220,
    height: 112,
    radius,
    stroke: 0.5,
  };
  return {
    slotId: "exception.outcome",
    fieldPath: ["exception", "outcome"],
    container,
    unsupportedGeometry: hasRoughBox ? ("rough-box" as const) : undefined,
  };
}
