import { Motion } from "../../../motion";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EvidenceLiteralValue } from "./EvidenceLiteralValue";
import { TRANSFER_CUE } from "./evidenceTiming";
import type { Input } from "./LateTypeEvidence.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  frame: number;
  accent: string;
  background: string;
};
/** Frames a value takes to transfer into the output column. */
const TRANSFER_FRAMES = 28;
/**
 * Intact strings travel into retained output slots under either type policy.
 */
export function EvidenceOutputCell({
  input,
  index,
  frame,
  accent,
  background,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const value = input.values[index];
  const progress = Motion.ramp({
    frame,
    at: TRANSFER_CUE + index * motion.stagger.list,
    dur: motion.scale(TRANSFER_FRAMES),
    easing: motion.travel.easing,
  });
  const x = Motion.mix({
      t: progress,
      from: 88,
      to: 564,
    }),
    y = 225 + index * 50;
  const box = { x: x - 24, y, width: 330, height: 42 };
  return frame >= TRANSFER_CUE ? (
    <g data-output-value={value} x={x} y={y + 26}>
      <StockRect
        {...box}
        fill={background}
        stroke={
          index === input.values.length - 1 ? tokens.color.highlight : accent
        }
      />
      <EvidenceLiteralValue
        value={value}
        x={x}
        y={y + 26}
        box={box}
        index={index}
        isOutput
      />
    </g>
  ) : undefined;
}
