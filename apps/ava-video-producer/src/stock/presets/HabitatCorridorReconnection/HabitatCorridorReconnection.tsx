import { HabitatBalance } from "./HabitatBalance/HabitatBalance";
import { HabitatDecision } from "./HabitatDecision";
import { HabitatHeader } from "./HabitatHeader";
import { HabitatPlan } from "./HabitatPlan/HabitatPlan";
import { useHabitatState } from "./useHabitatState";
import { useHabitatType } from "./useHabitatType";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./HabitatCorridorReconnection.schema";
import type { ReactNode } from "react";

/** Inputs for HabitatCorridorReconnection. */
type Props = GraphicProps & { input: Input };

/**
 * A strip of land and a deck over a road connect two patches of habitat. The
 * strip takes its land from the rest of one fixed region, and nothing is said
 * about animals that would use it.
 */
export function HabitatCorridorReconnection({
  frame,
  accent,
  background,
  input,
}: Readonly<Props>): ReactNode {
  const state = useHabitatState(frame);
  const type = useHabitatType(input);
  return (
    <g>
      <HabitatHeader {...{ frame, input }} />
      <HabitatDecision
        decision={input.decision}
        reach={state.reach}
        type={type.label}
      />
      <HabitatPlan {...{ frame, accent, background, input, state, type }} />
      {input.showLandBalance ? (
        <HabitatBalance
          {...{ frame, accent, input, type }}
          moved={state.moved}
        />
      ) : undefined}
    </g>
  );
}
