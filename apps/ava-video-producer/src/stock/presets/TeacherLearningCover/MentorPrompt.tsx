import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneText } from "./SceneText";
import type { Input } from "./TeacherLearningCover.schema";
import type { ReactNode } from "react";

/** Paints mentor prompt at its authored placement. */
export function MentorPrompt({ input }: Readonly<{ input: Input }>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <StockRect
        data-teaching-board="true"
        x={592}
        y={300}
        width={316}
        height={118}
        rx={scales.corner(tokens.corner.chip)}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
      <SceneText
        text={input.session.prompt}
        fieldPath={["session", "prompt"]}
        container={{
          left: 592,
          top: 300,
          width: 316,
          height: 118,
          radius: scales.corner(tokens.corner.chip),
          stroke: scales.stroke(tokens.stroke.default) / 2,
        }}
        anchor="middle"
        slot={[750, 331, 284, 16, 4]}
      />
    </>
  );
}
