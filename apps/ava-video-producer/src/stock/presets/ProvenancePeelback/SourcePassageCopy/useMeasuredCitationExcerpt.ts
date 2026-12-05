import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { buildSlotIssuesMessage } from "../../../textFit/buildSlotIssuesMessage";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitText } from "../../../primitives/FitText/FitText";
import type { ComponentProps } from "react";

/** Measures the shared excerpt and underline run for SourcePassageCopy. */
export function useMeasuredCitationExcerpt(
  excerpt: Readonly<ComponentProps<typeof FitText>>,
  isSelected: boolean,
): StockTextLayout | undefined {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  if (!isSelected) {
    return undefined;
  }
  const slot = getWrappedSlotFromHint({
    ...excerpt,
    item: "provenance-peelback",
    role,
    tokenPath: "text.graphic.data",
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: excerpt.fit,
  });
  const measured = collector?.report(slot) ?? getStockTextLayoutFromSlot(slot);
  if (!measured.ok && !collector) {
    throw new Error(buildSlotIssuesMessage(measured.issues));
  }
  return measured.ok ? measured.value : undefined;
}
