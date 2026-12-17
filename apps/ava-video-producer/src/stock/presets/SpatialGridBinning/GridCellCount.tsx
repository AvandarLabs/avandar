import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  index: number;
  arrived: number;
  total: number;
  container: TextFitContainer;
};

/** Paints GridCell's count and measures every possible arrival count. */
export function GridCellCount({
  index,
  arrived,
  total,
  container,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slotId = `cells.${index}.count`;
  const slot = getWrappedSlotFromHint({
    item: collector?.item ?? "spatial-grid-binning",
    tokenPath: "text.graphic.data",
    role,
    text: String(arrived),
    x,
    y,
    width: 50,
    fontSize: 20,
    maxLines: 1,
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: { slotId, fieldPath: ["points"], container },
  });
  const envelopeTexts = Array.from({ length: total + 1 }, (_, count) => {
    return String(count);
  });
  const fitted = measureSlotForPaint({
    collector,
    slot: { ...slot, envelopeTexts },
  });
  return <PaintedFitText fitted={fitted} />;
}
