import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ChangeMarks } from "./ChangeMarks";
import { RevisionCurrentLines } from "./RevisionCurrentLines";
import { getDocumentFrame } from "./revisionLayoutHelpers";
import type { Input } from "./RevisionRestore.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  selectedIndex: number;
  isRestored: boolean;
  accent: string;
};
/** The document in use, showing one version's lines and never a mixture. */
export function RevisionDocument({
  input,
  selectedIndex,
  isRestored,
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
      />
      {isRestored && input.showChangedLines ? (
        <ChangeMarks input={input} selectedIndex={selectedIndex} />
      ) : undefined}
    </g>
  );
}
