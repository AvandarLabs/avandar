import { Motion } from "../../../../motion";
import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PocketCheckedLabel } from "../PocketCheckedLabel";
import { InputPlaceholder } from "./InputPlaceholder";
import type { Input } from "../PocketInference.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
};
/** The supplied input fold enters a writing area entirely inside the device. */
export function PocketInput({ frame, input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const progress = motion.ramp(frame, 38, motion.scale(16));
  const y = Motion.mix({
    t: progress,
    from: 218,
    to: 228,
  });
  return (
    <g>
      <StockRect
        data-internal-input="local"
        x={202}
        y={y}
        width={556}
        height={94}
        rx={scales.corner(3)}
        fill={tokens.color.ground}
        stroke={tokens.color.line}
      />
      <g opacity={progress}>
        {input.showLabels ? (
          <>
            <PocketCheckedLabel
              slotId="input.label"
              y={y + 16}
              color={tokens.color.textMuted}
            />
            <PocketCheckedLabel
              slotId="input.text"
              y={y + 38}
              color={tokens.color.text}
            />
          </>
        ) : (
          <InputPlaceholder y={y} />
        )}
      </g>
    </g>
  );
}
