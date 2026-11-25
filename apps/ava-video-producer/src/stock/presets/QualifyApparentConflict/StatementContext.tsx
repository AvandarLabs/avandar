import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./QualifyApparentConflict.schema";
import type { ReactNode } from "react";
/** Inputs for StatementContext. */
type Props = {
  frame: number;
  accent: string;
  statement: Input["statements"][number];
  index: number;
  contextY: number;
};
/** One original claim receives its own authored context label. */
export function StatementContext({
  frame,
  accent,
  statement,
  index,
  contextY,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const contextSlot = useStockWrappedTextSlot(`statements.${index}.context`);
  const contextMarker =
    index === 0 ? { "data-context-0": true } : { "data-context-1": true };
  return (
    <>
      <g
        {...contextMarker}
        data-y={contextY}
        opacity={motion.ramp(
          frame,
          60 + index * motion.scaleStagger(4),
          motion.scale(24),
        )}
      >
        <FitText
          slotContext={contextSlot}
          text={statement.context}
          x={0}
          y={contextY}
          width={360}
          fontSize={16}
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
