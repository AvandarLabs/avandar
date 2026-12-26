import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { COLUMN, getRowTop } from "./evidenceLayout.constants";
import type { ReactNode } from "react";

/** The empty cells of both columns, one for every row from the start. */
export function EvidenceSlots({
  numRows,
  background,
}: Readonly<{ numRows: number; background: string }>): ReactNode {
  const { line } = GraphicThemeHooks.useGraphicTokens().color;
  const strokeWidth = useCappedStroke("hairline");
  return (
    <g>
      {[COLUMN.source, COLUMN.result].flatMap((x) => {
        return Array.from({ length: numRows }, (_, index) => {
          return (
            <SteadyRect
              key={`${x}:${index}`}
              {...{ x, y: getRowTop(index), strokeWidth }}
              width={COLUMN.width}
              height={COLUMN.height}
              fill={background}
              stroke={line}
            />
          );
        });
      })}
    </g>
  );
}
