import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EnvelopeLabel } from "./EnvelopeLabel";
import { getAddressPlates } from "./getAddressPlates";
import { useHandoffPhases } from "./useHandoffPhases";
import type { Input } from "./SealedHandoff.schema";
import type { ReactNode } from "react";

/** The free edge every line keeps between its letters and the next plate. */
const PLATE_EDGE = 4;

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
  const { revealRule } = input;
  const { addressOpacity } = useHandoffPhases({ frame, revealRule });
  const plates = getAddressPlates(input);
  if (plates.length === 0 || addressOpacity === 0) {
    return undefined;
  }
  return (
    <g data-exterior-address="routing" opacity={addressOpacity}>
      {plates.map(({ field, y, box }) => {
        const height = box.height - PLATE_EDGE;
        return (
          <g key={field}>
            <rect {...box} fill={tokens.color.elevated} />
            <EnvelopeLabel
              text={input.address[field]}
              y={y}
              x={268}
              fittedSize={12}
              anchor="middle"
              color={tokens.color.textMuted}
              canvasOffset={canvasOffset}
              bounds={{ ...box, height }}
              bottom={box.y + height}
              slotId={`address.${field}`}
              fieldPath={["address", field]}
            />
          </g>
        );
      })}
    </g>
  );
}
