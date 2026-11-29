import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { Pill } from "../../graphics-common/Pill";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import type { Drawing } from "./DotMatrix.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the cohort heading layer for DotMatrix. */
export function CohortHeading({
  textSlots,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <Eyebrow
        slotContext={getChartSlot(textSlots, "displayCopy.cohortMatrix")}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["dot-matrix"].cohortMatrix,
        })}
      </Eyebrow>
      <Pill
        slotContext={getChartSlot(textSlots, "displayCopy.fictionalData")}
        x={748}
        y={44}
        width={148}
        text={getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["dot-matrix"].fictionalData,
        })}
        color={accent}
      />
    </>
  );
}
