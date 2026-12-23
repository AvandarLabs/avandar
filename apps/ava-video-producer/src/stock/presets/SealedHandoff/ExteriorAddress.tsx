import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EnvelopeLabel } from "./EnvelopeLabel";
import { useHandoffPhases } from "./useHandoffPhases";
import type { Input } from "./SealedHandoff.schema";
import type { ReactNode } from "react";

/** Lets the sender's plate meet the recipient's, with no seam in between. */
const PLATE_HEIGHT = 44;

type Props = {
  frame: number;
  input: Input;
  canvasOffset?: { x: number; y: number };
};
/** Routing information is intentionally visible on the closed envelope. */
export function ExteriorAddress({
  frame,
  input,
  canvasOffset = { x: 0, y: 0 },
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { revealRule, showLabels } = input;
  const { addressOpacity } = useHandoffPhases({ frame, revealRule });
  if (!showLabels || addressOpacity === 0) {
    return undefined;
  }
  const fields = [
    { field: "sender" as const, y: 64 },
    { field: "recipient" as const, y: 108 },
    ...(input.showExteriorReference
      ? [{ field: "reference" as const, y: 198 }]
      : []),
  ];
  return (
    <g data-exterior-address="routing" opacity={addressOpacity}>
      {fields.map(({ field, y }) => {
        const box = { x: 28, y: y - 16, width: 480, height: 40 };
        return (
          <g key={y}>
            <rect {...box} height={PLATE_HEIGHT} fill={tokens.color.elevated} />
            <EnvelopeLabel
              text={input.address[field]}
              y={y}
              x={268}
              fittedSize={12}
              anchor="middle"
              color={tokens.color.textMuted}
              canvasOffset={canvasOffset}
              bounds={box}
              slotId={`address.${field}`}
              fieldPath={["address", field]}
            />
          </g>
        );
      })}
    </g>
  );
}
