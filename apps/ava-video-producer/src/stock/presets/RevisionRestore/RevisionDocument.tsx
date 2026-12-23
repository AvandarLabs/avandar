import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RevisionCurrentLines } from "./RevisionCurrentLines";
import { getDocumentFrame } from "./revisionLayout";
import type { Input } from "./RevisionRestore.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  selectedIndex: number;
  isRestored: boolean;
  /** Strength of the marks beside the lines that the restore changes. */
  markOpacity: number;
  accent: string;
};
/** The document in use, showing one version's lines and never a mixture. */
export function RevisionDocument({
  input,
  selectedIndex,
  isRestored,
  markOpacity,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { radius, ...box } = getDocumentFrame({
    surface: input.surface,
    scales,
  });
  const strokeWidth = scales.stroke(tokens.stroke.default);
  const shownIndex = isRestored ? selectedIndex : input.revisions.length - 1;
  return (
    <g
      data-current-content={input.revisions[shownIndex].content.join("|")}
      data-surface={input.surface}
    >
      <SteadyRect
        x={box.left}
        y={box.top}
        width={box.width}
        height={box.height}
        rx={radius}
        fill={tokens.color.surface}
        stroke={accent}
        strokeWidth={strokeWidth}
      />
      <RevisionCurrentLines
        input={input}
        shownIndex={shownIndex}
        container={{ ...box, radius, stroke: strokeWidth / 2 }}
        marks={{
          selectedIndex,
          color: isRestored ? tokens.color.highlight : tokens.color.textMuted,
          opacity: markOpacity,
        }}
      />
    </g>
  );
}
