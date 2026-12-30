import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CELL_WHITESPACE } from "./getCellDisplayValue";
import { CLEANUP_ROW_GRID } from "./getCleanupEditSpan";
import type { Input } from "./CellNormalization.schema";
import type { ReactNode } from "react";

/** Explains the whitespace marks used by the values in CellNormalization. */
export function CleanupWhitespaceKey({
  rows,
}: Readonly<{ rows: Input["rows"] }>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const marks = CELL_WHITESPACE.filter(({ source }) => {
    return rows.some(({ before, after }) => {
      return before.includes(source) || after.includes(source);
    });
  });
  const { top, pitch, height } = CLEANUP_ROW_GRID;
  const baseline = top + pitch * (rows.length - 1) + height + 17;
  return marks.length ? (
    <g data-whitespace-key="marks">
      {marks.map(({ source, mark, name }, index) => {
        return (
          <FitText
            key={source}
            text={`${mark} ${name}`}
            x={64 + index * 144}
            y={baseline}
            width={144}
            maxLines={1}
            fontSize={12}
            color={tokens.color.textMuted}
            fit={{
              slotId: `whitespaceKey.${name}`,
              fieldPath: ["showWhitespace"],
            }}
          />
        );
      })}
    </g>
  ) : null;
}
