import { getPolylineUntilShare } from "./getPolylineUntilShare";
import { ModelScan } from "./ModelScan";
import { PocketPulse } from "./PocketPulse";
import { PocketRouteSection } from "./PocketRouteSection";
import { usePocketRoute } from "./usePocketRoute";
import type { Input } from "./PocketInference.schema";
import type { PulsePhases } from "./usePocketPhases";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string; phases: PulsePhases };

/**
 * One pulse carries the instruction through the model to the response. It
 * draws the route through the gutters behind it, and a rule in the model
 * while it is inside.
 */
export function PocketProcessing({
  input,
  accent,
  phases,
}: Readonly<Props>): ReactNode {
  const route = usePocketRoute(input);
  if (phases.toModel <= 0 && !phases.isPulsing) {
    return undefined;
  }
  const { strokeWidth, reach } = route;
  const line = { strokeWidth, accent };
  // The leg the pulse is on is the last one it has set out on. It waits at the
  // start of the first one.
  const leg =
    (["toResponse", "scan"] as const).find((name) => {
      return phases[name] > 0;
    }) ?? "toModel";
  const trail = getPolylineUntilShare({
    points: route[leg],
    share: phases[leg],
  });
  return (
    <g>
      <PocketRouteSection
        name="to-model"
        points={route.toModel}
        progress={phases.toModel}
        {...line}
      />
      <PocketRouteSection
        name="to-response"
        points={route.toResponse}
        progress={phases.toResponse}
        {...line}
      />
      <ModelScan points={route.scan} progress={phases.scan} {...line} />
      {phases.isPulsing ? (
        <PocketPulse
          center={trail[trail.length - 1]}
          reach={reach}
          accent={accent}
        />
      ) : undefined}
    </g>
  );
}
