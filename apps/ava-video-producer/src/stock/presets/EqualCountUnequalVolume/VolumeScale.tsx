import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ScaleNumbers } from "./ScaleNumbers";
import { BARS, getShelfTop, SCALE } from "./volumePlaces";
import type { Input } from "./EqualCountUnequalVolume.schema";
import type { ReactNode } from "react";

type Props = { measure: Input["measure"]; accent: string };

/** How far the mark at the maximum reaches down. */
const TICK = 8;

/** The one scale of both shelves. Its zero runs down past every bar. */
export function VolumeScale({ measure, accent }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const stroke = useQuietLineColor({ accent, on: "ground" });
  const { x, y, width } = SCALE;
  const zeroX = x - strokeWidth / 2;
  const bottom = getShelfTop(1) + BARS.totalY + BARS.height + 4;
  const line = `M${zeroX} ${bottom} V${y} H${x + width} v${TICK}`;
  return (
    <g>
      <g data-byte-scale={measure.scaleMaximumBytes}>
        <SteadyShape
          shape={{ kind: "path", d: line }}
          profile={sketch.shape}
          fill="none"
          {...{ stroke, strokeWidth }}
        />
      </g>
      <ScaleNumbers measure={measure} />
    </g>
  );
}
