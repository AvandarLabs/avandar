import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { getTerminalHeadingSlot } from "../../presets/TerminalType/getTerminalTypeTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";
/** Supplies TerminalType with its authored study label. */
export function TerminalHeading(): ReactNode {
  const slot = getTerminalHeadingSlot(GraphicThemeHooks.useGraphicTheme());
  return (
    <Eyebrow slotContext={slot}>
      {getStockDisplayCopyFromDescriptor({
        descriptor: LEGACY_DISPLAY_COPY["terminal-type"].terminalType,
      })}
    </Eyebrow>
  );
}
