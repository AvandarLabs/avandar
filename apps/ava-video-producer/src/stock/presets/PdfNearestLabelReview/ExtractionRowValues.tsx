import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { translateRawReviewSlot } from "./PdfNearestLabelReviewTextGeometry";
import type { Input } from "./PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

type Props = {
  figure: Input["figure"];
  x: number;
};

/** Renders the checked literal figure and coordinates inside ExtractionRow. */
export function ExtractionRowValues({ figure, x }: Readonly<Props>): ReactNode {
  const figureSlot = translateRawReviewSlot(
    useStockRawTextSlot("extraction.figure"),
    x + 12,
  );
  const coordinatesSlot = translateRawReviewSlot(
    useStockRawTextSlot("extraction.coordinates"),
    x + 12,
  );
  const coords = `≈ ${figure.x.toPrecision(4)}, ${figure.y.toPrecision(4)}`;
  return (
    <>
      <LiteralDataText
        slotContext={figureSlot}
        value={figure.text}
        x={x + 12}
        y={507}
      />
      <LiteralDataText
        slotContext={coordinatesSlot}
        value={coords}
        x={x + 12}
        y={532}
      />
    </>
  );
}
