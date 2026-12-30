import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getLeaseState } from "./getLeaseState";
import { LeaseCaptions } from "./LeaseCaptions";
import { LeasePoolDock } from "./LeasePoolDock/LeasePoolDock";
import { LEASE_DEPARTURE, LEASE_POOL, LEASE_SETUP } from "./leaseShape";
import { LeaseSocket } from "./LeaseSocket/LeaseSocket";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ExpiringLease.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

function _getRouteOpacity({
  frame,
  motion,
}: Readonly<{
  frame: number;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
}>): number {
  return getSteadyProgress({
    frame,
    from: LEASE_SETUP - 1,
    to: Math.min(LEASE_DEPARTURE, LEASE_SETUP + motion.chip),
    easing: motion.reveal.easing,
  });
}

/** One token expires into neutral custody without inferring a successor. */
export function ExpiringLease({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const state = getLeaseState({ frame, input, motion });
  const { holder, token } = state;
  return (
    <g>
      <LeasePoolDock {...{ frame, tokens, scales }} />
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${holder.x} ${holder.y} L${LEASE_POOL.x} ${LEASE_POOL.y}`,
        }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={tokens.color.line}
        strokeWidth={Math.min(6, scales.stroke(tokens.stroke.default))}
        strokeDasharray={atomic.dash.airy.join(" ")}
        opacity={_getRouteOpacity({ frame, motion })}
      />
      {input.participants.map((participant, index) => {
        return (
          <LeaseSocket
            key={participant.id}
            participant={participant}
            index={index}
            {...{ input, frame, accent }}
            occupied={state.occupied && participant.id === input.holderId}
            elapsed={state.elapsed}
          />
        );
      })}
      <circle data-permission-token="single" {...token} r={12} fill={accent} />
      {input.showLabels ? (
        <LeaseCaptions input={input} state={state} />
      ) : undefined}
    </g>
  );
}
