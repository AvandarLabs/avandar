import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TranslatedStatementLabel } from "./TranslatedStatementLabel";
import type { Input } from "./QualifyApparentConflict.schema";
import type { ReactNode } from "react";
/** Inputs for StatementContext. */
const CONTEXT_FONT_SIZE = 16;

type Props = {
  frame: number;
  accent: string;
  statement: Input["statements"][number];
  index: number;
  contextY: number;
  offsetX: number;
};
/** One original claim receives its own authored context label. */
export function StatementContext({
  frame,
  accent,
  statement,
  index,
  contextY,
  offsetX,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <>
      <g
        {...{ [`data-context-${index}`]: true }}
        data-y={contextY}
        opacity={motion.ramp(
          frame,
          60 + index * motion.scaleStagger(4),
          motion.scale(24),
        )}
      >
        <TranslatedStatementLabel
          text={statement.context}
          x={0}
          offsetX={offsetX}
          fieldPath={["statements", index, "context"]}
          y={contextY}
          width={360}
          fontSize={CONTEXT_FONT_SIZE}
          maxLines={3}
          anchor="middle"
          color={index ? tokens.color.positive : accent}
          breakLongWords
          normalizeWhitespace
        />
      </g>
    </>
  );
}
