import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DisclosureCheckedLabel } from "./DisclosureCheckedLabel";
import type { Input } from "./DisclosureAperture.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

const CAPTION_SLOT_IDS = [
  "copy.boundary",
  "copy.source",
  "copy.destination",
  "copy.retain",
  "copy.share",
  "copy.example",
] as const;

/**
 * Source, destination and explicit policy legends retain their authored
 * wording.
 */
export function DisclosureCopy({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  if (!input.showLabels) {
    return undefined;
  }
  return (
    <g>
      {CAPTION_SLOT_IDS.map((slotId) => {
        return (
          <DisclosureCheckedLabel
            key={slotId}
            slotId={slotId}
            color={tokens.color.textMuted}
          />
        );
      })}
    </g>
  );
}
