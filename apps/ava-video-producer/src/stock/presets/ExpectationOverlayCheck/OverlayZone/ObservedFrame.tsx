import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PAIR, ZONE } from "../stationLayout.constants";
import type { ReactNode } from "react";

type Props = {
  /** The case it belongs to. */
  id: string;
  /** Whether nothing was observed. */
  isEmpty: boolean;
  /** The first baseline of the case. */
  y: number;
  accent: string;
};

/** Room at both ends of the line to the observed value. */
const TIE_ROOM = 6;

/** The frame that stands for the observed value, tied to its slot. */
export function ObservedFrame({
  id,
  isEmpty,
  y,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch, dash } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const stroke = useQuietLineColor({ accent, on: "ground" });
  const { inset } = ZONE;
  const line = {
    stroke,
    strokeWidth,
    strokeDasharray: isEmpty ? dash.placeholder.join(" ") : undefined,
  };
  const x = ZONE.x + inset;
  const middle = y + ZONE.target + ZONE.height / 2;
  return (
    <>
      <SteadyShape
        {...line}
        shape={{
          kind: "line",
          x1: PAIR.x + PAIR.width + TIE_ROOM,
          y1: middle,
          x2: ZONE.x - TIE_ROOM,
          y2: middle,
        }}
        profile={sketch.shape}
      />
      <g data-observed-frame={id}>
        <SteadyRect
          {...line}
          x={x}
          y={y + ZONE.target + inset}
          width={ZONE.width - 2 * inset}
          height={ZONE.height - 2 * inset}
          fill="none"
        />
      </g>
    </>
  );
}
