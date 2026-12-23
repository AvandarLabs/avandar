import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getTextLinesFromLayout } from "../../primitives/FitText/wrapTextToLines";
import { getConservativeWidthFromText } from "../../text/getConservativeWidthFromText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { RowPlace } from "./getCustodyLayoutFromInput";
import type { ReactNode } from "react";

type Props = { index: number; text: string; place: RowPlace };

/**
 * Where the ID is measured, with more than enough room for any on one line.
 * How much of it there is beside the container is settled when it is painted.
 */
const MEASURED_AT = { x: 300, width: 370 };

/** How wide the ID is painted at its full size. */
function _getWidth(fitted: Readonly<StockTextLayout>): number {
  const { fontSize, role } = fitted.slot;
  // The width a layout reports for Arial has much to spare.
  return role.fontId === "arial"
    ? getConservativeWidthFromText({
        text: getTextLinesFromLayout(fitted).join(""),
        fontSize,
      })
    : fitted.width;
}

/**
 * The container's ID, always on one line beside it, clear of the rail and of
 * the facts under that. Only an ID wider than its place gets smaller.
 */
export function ContainerIdentityLabel({
  index,
  text,
  place,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { x, baseline, width } = place.id;
  const fitted = measureSlotForPaint({
    collector,
    slot: getWrappedSlotFromHint({
      item: "cold-chain-custody",
      tokenPath: "text.graphic.data",
      role,
      text,
      ...MEASURED_AT,
      y: place.y + baseline,
      fontSize: 12,
      maxLines: 1,
      normalizeWhitespace: true,
      breakLongWords: true,
      hint: {
        slotId: `crates.${index}.id`,
        fieldPath: ["crates", index, "id"],
      },
    }),
  });
  const scale = fitted ? Math.min(1, width / _getWidth(fitted)) : 1;
  return (
    <g transform={`translate(${x} ${baseline}) scale(${scale})`}>
      <PaintedFitText fitted={fitted} position={{ x: 0, y: 0 }} />
    </g>
  );
}
