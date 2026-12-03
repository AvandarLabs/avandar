import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SealedHandoffCheckedLabel } from "./SealedHandoffCheckedLabel";
import type { Input } from "./SealedHandoff.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input };
/** Routing information is intentionally visible on the closed envelope. */
export function ExteriorAddress({ frame, input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  if (
    !input.showLabels ||
    frame < 66 ||
    (input.revealRule === "recipient" && frame > 120)
  ) {
    return undefined;
  }
  const labels = [
    { slotId: "address.sender", y: 64 },
    { slotId: "address.recipient", y: 108 },
    ...(input.showExteriorReference
      ? [{ slotId: "address.reference", y: 198 }]
      : []),
  ];
  return (
    <g data-exterior-address="routing">
      {labels.map(({ slotId, y }) => {
        return (
          <g key={y}>
            <rect
              x={28}
              y={y - 16}
              width={480}
              height={40}
              fill={tokens.color.elevated}
            />
            <SealedHandoffCheckedLabel
              slotId={slotId}
              color={tokens.color.textMuted}
            />
          </g>
        );
      })}
    </g>
  );
}
