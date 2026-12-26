import { Motion } from "../../../../motion";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { InputPlaceholder } from "./InputPlaceholder";
import { PocketInputLabels } from "./PocketInputLabels";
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
  const container = {
    left: 202,
    top: y,
    width: 556,
    height: 94,
    radius: scales.corner(3),
    stroke: 0.5,
  };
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
