import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RESPONSE_CARD } from "./pocketCards";
import { ResponseWriting } from "./ResponseWriting/ResponseWriting";
import type { Input } from "./PocketInference.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  accent: string;
  /** How far the border has opened from the port the pulse arrives at. */
  opening: number;
  /** How much of the label and all lines shows. */
  answerOpacity: number;
};

/** The widest border that stays above the response's label. */
const MAX_BORDER_WIDTH = 8;

/**
 * The response's border opens where the pulse arrived. Its label and lines
 * come in together once it is open.
 */
export function PocketResponse({
  input,
  accent,
  opening,
  answerOpacity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const border = scales.stroke(tokens.stroke.default);
  const { x, width } = RESPONSE_CARD;
  const height = RESPONSE_CARD.height * opening;
  const y = RESPONSE_CARD.y + (RESPONSE_CARD.height - height) / 2;
  return (
    <g>
      <SteadyRect
        data-internal-response="local"
        data-response-progress={opening}
        {...{ x, y, width, height }}
        rx={scales.corner(3)}
        fill={tokens.color.surface}
        stroke={opening > 0 ? accent : "none"}
      />
      {opening > 0 ? (
        <SteadyShape
          shape={{ kind: "path", d: `M${x} ${y} h${width} v${height}` }}
          profile={tokens.sketch.shape}
          fill="none"
          stroke={accent}
          strokeWidth={Math.min(border, MAX_BORDER_WIDTH)}
        />
      ) : undefined}
      <g data-response-writing="authored" opacity={answerOpacity}>
        <ResponseWriting {...{ input, accent }} />
      </g>
    </g>
  );
}
