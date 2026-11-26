import { Text } from "../../graphics-common/Text";
import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { getStockRawTextSlot } from "../../primitives/stockTextSlots";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getMinimumCountTextSlots } from "./getMinimumCountTextSlots/getMinimumCountTextSlots";
import { LocalCountSheet } from "./LocalCountSheet";
import { PublicCountMap } from "./PublicCountMap";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./MinimumCountMapSuppression.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

const BANNER_AND_LEGEND_IDS = [
  "copy.context",
  "copy.before",
  "copy.after",
  "labels.local",
  "labels.public",
  "labels.suppressed",
  "labels.zero",
  "labels.missing",
] as const;

/**
 * Thresholded aggregate release with zero, missing and suppression distinct.
 */
export function MinimumCountMapSuppression({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getMinimumCountTextSlots({ input, theme });
  const thresholdSlot = getStockRawTextSlot(slots, "minimum");
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <CheckedLabels slots={slots} ids={BANNER_AND_LEGEND_IDS} />
        <Text x={480} y={300} anchor="middle" slotContext={thresholdSlot}>
          ≥{input.minimum}
        </Text>
        <LocalCountSheet input={input} frame={frame} />
        <PublicCountMap input={input} frame={frame} accent={accent} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
