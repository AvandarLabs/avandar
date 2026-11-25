import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PocketCheckedLabel } from "./PocketCheckedLabel";
import type { Input } from "./PocketInference.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

const COPY_SLOT_IDS = ["copy.device", "copy.boundary", "copy.example"] as const;

/**
 * Supplied captions describe this illustrative bounded task without performance
 * claims.
 */
export function DeviceCopy({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-device-copy="captions">
      {input.showLabels
        ? COPY_SLOT_IDS.map((slotId) => {
            return (
              <PocketCheckedLabel
                key={slotId}
                slotId={slotId}
                color={tokens.color.textMuted}
              />
            );
          })
        : undefined}
    </g>
  );
}
