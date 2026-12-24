import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PortfolioLearner } from "./PortfolioLearner";
import { SceneText } from "./SceneText";
import type { Input } from "./ReturningLearnerWorktable.schema";
import type { ReactNode } from "react";

type Props = { input: Input; portfolioOffset: number; accent: string };
/** Draws the PortfolioCarrier group with fixed authored geometry. */
export function PortfolioCarrier({
  input,
  portfolioOffset,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <PortfolioLearner portfolioOffset={portfolioOffset} accent={accent} />
      <SceneText
        text={input.people.learner}
        fieldPath={["people", "learner"]}
        anchor="middle"
        slot={[170 + portfolioOffset, 193, 170, 14, 3]}
      />
      <g data-portfolio-base="true">
        <SketchedShape
          shape={{
            kind: "path",
            d: `M${260 + portfolioOffset} 288 H${300 + (input.priorWork.length - 1) * 50 + portfolioOffset}`,
          }}
          profile={tokens.sketch.shape}
          stroke={accent}
          strokeWidth={scales.stroke(tokens.stroke.emphasis)}
        />
      </g>
    </>
  );
}
