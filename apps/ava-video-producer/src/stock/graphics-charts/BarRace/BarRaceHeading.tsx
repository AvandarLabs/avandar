import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { Pill } from "../../graphics-common/Pill";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { ChartText } from "../ChartText";
import type { BarRaceHeadingData } from "./BarRace.types";
import type { ReactNode } from "react";

type Props = BarRaceHeadingData;

/** Renders the bar race heading layer for BarRace. */
export function BarRaceHeading(options: Readonly<Props>): ReactNode {
  return (
    <>
      <Eyebrow
        fit={getFitFromSlot(getChartSlot(
          options.textSlots,
          "displayCopy.rankingInMotion",
        ))}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["bar-race"].rankingInMotion,
        })}
      </Eyebrow>
      <Pill
        fit={getFitFromSlot(getChartSlot(
          options.textSlots,
          "displayCopy.fictionalData",
        ))}
        x={748}
        y={44}
        width={148}
        text={getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["bar-race"].fictionalData,
        })}
        color={options.accent}
      />
      <ChartText role="title" slot={getChartSlot(options.textSlots, "heading")}>
        {options.input.heading}
      </ChartText>
    </>
  );
}
