import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { COLLAPSE_CUE, OFFLINE_CUE } from "../offlineLedgerScheduleHelpers";
import { useLedgerLine } from "../useLedgerLine";
import { LedgerConnectionPath } from "./LedgerConnectionPath";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
};

/**
 * The connection arc collapses before the first entry is written and stays
 * unavailable during the hold.
 */
export function LedgerConnection({
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useLedgerLine("arc");
  const motion = GraphicThemeHooks.useGraphicMotion();
  // The arc has collapsed by the cue the connection reads unavailable, on
  // any curve the theme names.
  const connection =
    1 -
    getSteadyProgress({
      frame,
      from: COLLAPSE_CUE,
      to: OFFLINE_CUE,
      easing: motion.exit.easing,
    });
  const isOnline = frame < OFFLINE_CUE;
  return (
    <g data-connection={isOnline ? "available" : "unavailable"}>
      <LedgerConnectionPath
        accent={accent}
        tokens={tokens}
        strokeWidth={strokeWidth}
        connection={connection}
      />
      <circle
        cx={748}
        cy={130}
        r={3}
        fill={isOnline ? accent : tokens.color.inactive}
      />
      {isOnline ? undefined : (
        <SketchedShape
          shape={{ kind: "path", d: "M740 122 l16 16" }}
          profile={tokens.sketch.shape}
          stroke={tokens.color.inactive}
        />
      )}
    </g>
  );
}
