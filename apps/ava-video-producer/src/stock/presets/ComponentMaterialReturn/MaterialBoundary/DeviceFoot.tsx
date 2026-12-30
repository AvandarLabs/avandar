import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  isAppliance: boolean;
  left: number;
  right: number;
  /** The floor of the device. */
  y: number;
  stroke: string;
  strokeWidth: number;
};

const BASE = { height: 10, corner: 5, inset: 5 };
const DIAL = 2.5;
const FEET = { inset: 10, height: 7 };

/** What a device stands on: a base with a dial, or the feet of a module. */
export function DeviceFoot({
  isAppliance,
  left,
  right,
  y,
  ...line
}: Readonly<Props>): ReactNode {
  const profile = GraphicThemeHooks.useGraphicTokens().sketch.shape;
  if (!isAppliance) {
    const [first, last] = [left + FEET.inset, right - FEET.inset];
    return (
      <SteadyShape
        {...line}
        profile={profile}
        fill="none"
        shape={{
          kind: "path",
          d: `M${first} ${y}v${FEET.height}M${last} ${y}v${FEET.height}`,
        }}
      />
    );
  }
  const [start, end] = [left + BASE.inset, right - BASE.inset];
  const bottom = y + BASE.height;
  return (
    <>
      <SteadyShape
        {...line}
        profile={profile}
        fill="none"
        shape={{
          kind: "path",
          d: `M${start} ${y}L${start + BASE.corner} ${bottom}H${end - BASE.corner}L${end} ${y}`,
        }}
      />
      <circle
        cx={(left + right) / 2}
        cy={y + BASE.height / 2}
        r={DIAL}
        fill={line.stroke}
      />
    </>
  );
}
