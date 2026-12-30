import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { INSTRUCTION_CARD } from "../pocketCards";
import { InputPlaceholder } from "./InputPlaceholder";
import { PocketInputLabels } from "./PocketInputLabels";
import type { Input } from "../PocketInference.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  /** How much of the instruction shows, all of it at once. */
  opacity: number;
};

/** The supplied instruction fades in whole on a card inside the device. */
export function PocketInput({ input, opacity }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { x, y, width, height } = INSTRUCTION_CARD;
  const radius = scales.corner(3);
  const container = { left: x, top: y, width, height, radius, stroke: 0.5 };
  return (
    <g>
      <SteadyRect
        data-internal-input="local"
        {...INSTRUCTION_CARD}
        rx={radius}
        fill={tokens.color.ground}
        stroke={tokens.color.line}
      />
      <g data-instruction="authored" opacity={opacity}>
        {input.showLabels ? (
          <PocketInputLabels
            {...{ input, y, container }}
            color={tokens.color}
          />
        ) : (
          <InputPlaceholder y={y} />
        )}
      </g>
    </g>
  );
}
