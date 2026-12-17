import { FitText } from "../../primitives/FitText/FitText";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type {
  TextFitContainer,
  TextFitHint,
} from "../../textFit/textFit.types";
import type { Input } from "./ExceptionDetour.schema";
import type { ReactNode } from "react";
/** Inputs for ExceptionOutcome. */
type Props = { input: Input; targetY: number; accent: string };

function _getOutcomeFit({
  tokens,
  container,
}: Readonly<{
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  container: TextFitContainer;
}>): TextFitHint {
  return {
    slotId: "exception.outcome",
    fieldPath: ["exception", "outcome"],
    container,
    unsupportedGeometry: tokens.sketch.box.roughness ? "rough-box" : undefined,
  };
}

/** A separate destination contains the authored exceptional outcome. */
export function ExceptionOutcome({
  input,
  targetY,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const radius = scales.corner(tokens.corner.card);
  const container = {
    left: 690,
    top: targetY - 46,
    width: 220,
    height: 112,
    radius,
    stroke: 0.5,
  };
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
          fit={_getOutcomeFit({ tokens, container })}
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
