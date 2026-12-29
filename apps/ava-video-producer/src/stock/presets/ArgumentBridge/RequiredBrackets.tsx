import { getCueOpacity } from "../../primitives/getCueOpacity";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STUB_CONTACT, STUB_CUE } from "./argumentSchedule";
import type { ReactNode } from "react";

type Props = { frame: number; accent: string; railY: number; width: number };

/** How far a bracket reaches above and below the rail. */
const REACH = 16;
/** The upright of each bracket and the end of its two arms. */
const BRACKETS = [
  { side: "left", x: 30, armX: 44 },
  { side: "right", x: 930, armX: 916 },
];

/**
 * Brackets around both ends of the joined rail when every reason is needed.
 * They stand clear of the rail, so it stays one line.
 */
export function RequiredBrackets({
  frame,
  accent,
  railY,
  width,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  if (frame < STUB_CUE) {
    return null;
  }
  return (
    <g
      data-required-brackets="true"
      opacity={getCueOpacity({
        frame,
        cue: STUB_CUE,
        fullBy: STUB_CONTACT,
        step: reveal,
      })}
    >
      {BRACKETS.map(({ side, x, armX }) => {
        return (
          <SteadyShape
            key={side}
            shape={{
              kind: "path",
              d: `M${armX} ${railY - REACH} H${x} V${railY + REACH} H${armX}`,
            }}
            profile={sketch.shape}
            stroke={accent}
            strokeWidth={width}
          />
        );
      })}
    </g>
  );
}
