import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { ChartText } from "../../graphics-charts/ChartText";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = { textSlots: readonly SingleLineTextSlot[] };

/** Renders the cards footer layer for StaggerCards. */
export function CardsFooter({ textSlots }: Readonly<Props>): ReactNode {
  return (
    <>
      <ChartText
        slot={getChartSlot(textSlots, "displayCopy.conceptualCards")}
        role="pill"
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["stagger-cards"].conceptualCards,
        })}
      </ChartText>
      <ChartText
        slot={getChartSlot(textSlots, "displayCopy.siblingsArriveInSequence")}
        role="pill"
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor:
            LEGACY_DISPLAY_COPY["stagger-cards"].siblingsArriveInSequence,
        })}
      </ChartText>
    </>
  );
}
