import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { type Props } from "./CellNormalizationShared/CellNormalizationShared.types";
import { CleanupHeadings } from "./CleanupHeadings";
import { CleanupRow } from "./CleanupRow";
import { getCellNormalizationTextSlots } from "./getCellNormalizationTextSlots/getCellNormalizationTextSlots";
import { OriginalValueRail } from "./OriginalValueRail";
import type { ReactNode } from "react";
/** Replace authored changed cells and retain the exact original-value rail. */
export function CellNormalization({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getCellNormalizationTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <CleanupHeadings input={input} frame={frame} accent={accent} />
        <OriginalValueRail frame={frame} input={input} accent={accent} />
        {input.rows.map((row, index) => {
          return (
            <CleanupRow
              key={row.id}
              row={row}
              index={index}
              frame={frame}
              input={input}
              accent={accent}
            />
          );
        })}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
