import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useClinicLine, type ClinicPart } from "./useClinicLine";
import type { ReactNode } from "react";

type Props = {
  /** The middle of the cross. */
  x: number;
  y: number;
  /** From the middle to the end of each arm. */
  reach: number;
  line: Extract<ClinicPart, "cross" | "headerCross">;
  accent: string;
};

/**
 * The cross the clinic carries. It also stands before the clinic's name over
 * the roster, so both are read as the same clinic.
 */
export function ClinicCross({
  x,
  y,
  reach,
  line,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const [left, right] = [x - reach, x + reach];
  return (
    <SteadyShape
      shape={{
        kind: "path",
        d: `M${x} ${y - reach} V${y + reach} M${left} ${y} H${right}`,
      }}
      profile={sketch.shape}
      stroke={accent}
      strokeWidth={useClinicLine(line)}
    />
  );
}
