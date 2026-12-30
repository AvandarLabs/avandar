import { Motion } from "../../../../motion";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { QuarantineState } from "../getQuarantineStateFromFrame";
import type { Input } from "../InvalidTableQuarantine.schema";
import type { ReactNode } from "react";

/** Each mark's own place, so neither can be read as the other. */
const MARKS = {
  failedAttempt: "M690 304 l20 20 m0 -20 l-20 20",
  completedAttempt: "M690 316 l8 8 l16 -20",
  completeReload: "M690 354 l8 8 l16 -20",
} as const;

type Props = Pick<QuarantineState, "attemptReach" | "opening"> & {
  accent: string;
  outcome: Input["attempt"]["outcome"];
  /** Whether the committed replacement can be read. */
  isReloadReadable: boolean;
};

/**
 * Marks how the attempt ended, once it is stopped, and, apart from it, that the
 * reload is in. The attempt steps back as the reload is uncovered, so that at
 * rest the reload's check is the one that speaks for the table.
 */
export function QuarantineAttemptOutcome({
  accent,
  outcome,
  attemptReach,
  opening,
  isReloadReadable,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const line = {
    profile: tokens.sketch.shape,
    fill: "none",
    strokeWidth: scales.stroke(tokens.stroke.emphasis),
  };
  return (
    <>
      {attemptReach === 1 ? (
        <g data-attempt-outcome={outcome}>
          <SteadyShape
            {...line}
            shape={{ kind: "path", d: MARKS[`${outcome}Attempt`] }}
            stroke={tokens.color.highlight}
            opacity={Motion.mix({
              t: opening,
              from: 1,
              to: tokens.alpha.dimmed,
            })}
          />
        </g>
      ) : null}
      {isReloadReadable ? (
        <g data-reload-outcome="complete">
          <SteadyShape
            {...line}
            shape={{ kind: "path", d: MARKS.completeReload }}
            stroke={accent}
          />
        </g>
      ) : null}
    </>
  );
}
