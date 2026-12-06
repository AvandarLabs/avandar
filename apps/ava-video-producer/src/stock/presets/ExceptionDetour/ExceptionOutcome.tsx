import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { FitText } from "../../primitives/FitText/FitText";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./ExceptionDetour.schema";
import type { ReactNode } from "react";
/** Inputs for ExceptionOutcome. */
type Props = { input: Input; targetY: number; accent: string };

function _getOutcomeFitProps(
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>,
  container: TextFitContainer,
) {
  const identity = {
    slotId: "exception.outcome",
    fieldPath: ["exception", "outcome"],
  };
  if (
    VIDEO_FONT_REGISTRY[tokens.text.graphic.data.fontId].source !== "curated"
  ) {
    // Classic uses the authored wrapper even when its lines cross the card.
    return {
      slotContext: {
        ...identity,
        item: "exception-detour",
        tokenPath: "text.graphic.data",
      },
    };
  }
  return {
    fit: {
      ...identity,
      container,
      unsupportedGeometry: tokens.sketch.box.roughness
        ? ("rough-box" as const)
        : undefined,
    },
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
          {..._getOutcomeFitProps(tokens, container)}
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
