import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { portfolioOffset: number; accent: string };
/** The learner, one arm out to hold the portfolio they come back with. */
export function PortfolioLearner({
  portfolioOffset,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g
      data-learner="true"
      transform={`translate(${225 + portfolioOffset} 270)`}
    >
      <PersonGlyph x={0} y={0} size={56} color={accent} omittedArms="right" />
      <g data-portfolio-hand="true">
        <SketchedShape
          shape={{ kind: "path", d: "M0 0 L25 -10 L35 -10" }}
          profile={tokens.sketch.shape}
          fill="none"
          stroke={accent}
          strokeWidth={scales.stroke(tokens.stroke.emphasis)}
        />
      </g>
    </g>
  );
}
