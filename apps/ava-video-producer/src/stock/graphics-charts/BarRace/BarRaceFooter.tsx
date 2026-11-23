import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { Motion } from "../../../motion";
import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { ChartText } from "../ChartText";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import type { BarRaceFooterData } from "./BarRace.types";
import type { ReactNode } from "react";

type Props = BarRaceFooterData;

/** Renders the bar race footer layer for BarRace. */
export function BarRaceFooter(options: Readonly<Props>): ReactNode {
  return (
    <>
      <ChartText
        role="data"
        slot={getChartSlot(
          options.textSlots,
          "displayCopy.illustrativeValuesFixed0100Scale",
        )}
        fill={options.color.textMuted}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor:
            LEGACY_DISPLAY_COPY["bar-race"].illustrativeValuesFixed0100Scale,
        })}
      </ChartText>
      <ChartText
        role="detail"
        slot={getChartSlot(
          options.textSlots,
          Math.round(Motion.mix({ t: options.t, from: 1, to: 2 })) === 1
            ? "displayCopy.periodTransition"
            : "displayCopy.periodFinal",
        )}
      >
        {Math.round(
          Motion.mix({
            t: options.t,
            from: 1,
            to: 2,
          }),
        ) === 1
          ? getStockDisplayCopyFromDescriptor({
              descriptor: LEGACY_DISPLAY_COPY["bar-race"].periodTransition,
            })
          : getStockDisplayCopyFromDescriptor({
              descriptor: LEGACY_DISPLAY_COPY["bar-race"].periodFinal,
            })}
      </ChartText>
    </>
  );
}
