import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CustodyObjectGlyph } from "./CustodyObjectGlyph";
import { useCustodyLine } from "./useCustodyLine";
import type { Input } from "./ColdChainCustody.schema";
import type { ReactNode } from "react";

type Props = {
  kind: Input["stops"][number]["kind"];
  x: number;
  y: number;
  size: number;
  color: string;
};

type CarrierArt = {
  d: string;
  circles: ReadonlyArray<{ cx: number; cy: number; r: number }>;
};

/** Stops on the move, on the same grid of 48 units as `ObjectGlyph`. */
const CARRIERS: Readonly<Record<"vehicle" | "courier", CarrierArt>> = {
  // A van: its load space, its cab and two wheels.
  vehicle: {
    d: "M-17 12 H-22 V-15 H6 V12 H-7 M6 -7 H14 L22 3 V12 H17 M7 12 H6",
    circles: [
      { cx: -12, cy: 13, r: 5 },
      { cx: 12, cy: 13, r: 5 },
    ],
  },
  // A person with a case in hand.
  courier: {
    d: "M-20 21 V8 Q-20 -5 -8 -5 Q4 -5 4 8 V21 M8 7 H20 V20 H8 Z M11 7 V2 H17 V7",
    circles: [{ cx: -8, cy: -15, r: 6 }],
  },
};

/**
 * What a stop is: a van or a courier for the ones that carry containers, and
 * a building for every facility.
 */
export function CustodyStopGlyph({
  kind,
  x,
  y,
  size,
  color,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const line = useCustodyLine("stop");
  if (kind !== "vehicle" && kind !== "courier") {
    return (
      <CustodyObjectGlyph
        part="stop"
        kind="building"
        {...{ x, y, size, color }}
      />
    );
  }
  const { d, circles } = CARRIERS[kind];
  return (
    <g
      transform={`translate(${x} ${y}) scale(${size / 48})`}
      fill={color}
      fillOpacity={scales.wash(atomic.opacity["6"])}
      stroke={color}
      strokeWidth={line}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
      {circles.map((circle) => {
        return <circle key={circle.cx} {...circle} />;
      })}
    </g>
  );
}
