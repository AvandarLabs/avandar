import { useContext } from "react";
import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { getStockRawTextSlot } from "../../primitives/stockTextSlots";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getGridLiteralCellLines } from "./getGridLiteralCellLines";
import { CELL_LINE_STEP } from "./PdfGridTextGeometry";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  slotPrefix?: string;
  offsetX?: number;
  offsetY?: number;
};

function _translateRawSlot(
  slot: SingleLineTextSlot,
  offsetX: number,
  offsetY: number,
): SingleLineTextSlot {
  return {
    ...slot,
    x: slot.x + offsetX,
    y: slot.y + offsetY,
    availableBounds: slot.availableBounds
      ? {
          ...slot.availableBounds,
          x: slot.availableBounds.x + offsetX,
          y: slot.availableBounds.y + offsetY,
        }
      : undefined,
  };
}

/**
 * Exact literal data wraps at whole graphemes inside an 84 px cell interior.
 *
 * Inside `PdfGridReconstruction`, each wrapped line reads its checked
 * `SingleLineTextSlot` from `StockTextSlotsContext`; standalone callers still
 * wrap via `getGridLiteralCellLines`.
 */
export function GridLiteralCell({
  value,
  x,
  y,
  slotPrefix,
  offsetX = 0,
  offsetY = 0,
}: Readonly<Props>): ReactNode {
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slots = useContext(StockTextSlotsContext);
  const lines = getGridLiteralCellLines({ value, role: data });
  return (
    <g data-raw-grid-value={value} aria-label={value}>
      {lines.map((lineValue, index) => {
        const slotContext =
          slotPrefix && slots
            ? _translateRawSlot(
                getStockRawTextSlot(slots, `${slotPrefix}.lines.${index}`),
                offsetX,
                offsetY,
              )
            : undefined;
        return (
          // prettier-ignore
          // Grapheme wrapping creates fixed text-line slots within
          // one cell. Duplicate literal lines must remain valid.
          // react-doctor-disable-next-line no-array-index-as-key
          <LiteralDataText key={index}
            value={lineValue}
            x={x}
            y={y + index * CELL_LINE_STEP}
            slotContext={slotContext}
          />
        );
      })}
    </g>
  );
}
