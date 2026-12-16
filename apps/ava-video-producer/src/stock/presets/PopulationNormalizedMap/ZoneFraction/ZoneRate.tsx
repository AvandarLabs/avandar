import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  index: number;
  y: number;
  color: string;
  count: number;
  rate: number;
  isNormalized: boolean;
};

/** Fits the count and its normalized replacement at the shared baseline. */
export function ZoneRate(props: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  const { index, y, color, count, rate, isNormalized } = props;
  const envelopeTexts = [String(count), String(rate)];
  const slot = getWrappedSlotFromHint({
    item: "population-normalized-map",
    tokenPath: "text.graphic.data",
    role,
    text: envelopeTexts[isNormalized ? 1 : 0],
    ...{ x: 750, y, width: 185, fontSize: 14, maxLines: 2 },
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: {
      slotId: `zones.${index}.currentRate`,
      fieldPath: ["zones", index, "records"],
    },
  });
  const fitted = measureSlotForPaint({
    collector,
    slot: { ...slot, envelopeTexts },
  });
  return <PaintedFitText fitted={fitted} color={color} />;
}
