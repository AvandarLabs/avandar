import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Pill } from "../../graphics-common/Pill";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import type { ReactNode } from "react";

const FICTIONAL_DATA_FIT = {
  slotId: "displayCopy.fictionalData",
  fieldPath: ["displayCopy", "fictionalData"],
} as const;

/** Renders the fictional-data badge for LineTrace. */
export function ChartBadge({
  accent,
}: Readonly<{ accent: string }>): ReactNode {
  return (
    <Pill
      fit={FICTIONAL_DATA_FIT}
      x={748}
      y={44}
      width={148}
      text={getStockDisplayCopyFromDescriptor({
        descriptor: LEGACY_DISPLAY_COPY["line-trace"].fictionalData,
      })}
      color={accent}
    />
  );
}
