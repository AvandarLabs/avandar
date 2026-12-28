import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FLOOR_Y } from "../rehearsalLayout.constants";
import { SchoolLocker } from "../SchoolLocker/SchoolLocker";
import { Classroom } from "./Classroom";
import { Footprints } from "./Footprints";
import type { Input } from "../SchoolTransitionRehearsal.schema";
import type { RehearsalScene } from "../useRehearsalScene";
import type { ReactNode } from "react";

type Props = { input: Input; scene: RehearsalScene; accent: string };

/** The hallway with the locker, the classroom's doorway and the way there. */
export function SchoolHallway({
  input: { stops, showFootprints },
  scene: { doorAngle, learnerX },
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const [locker, classroom] = stops;
  return (
    <g>
      <SteadyShape
        shape={{ kind: "path", d: `M48 ${FLOOR_Y} H912` }}
        profile={sketch.shape}
        stroke={quiet}
      />
      <SchoolLocker stopId={locker.id} {...{ doorAngle, accent }} />
      <Classroom stopId={classroom.id} accent={accent} />
      {showFootprints ? (
        <Footprints learnerX={learnerX} accent={accent} />
      ) : undefined}
    </g>
  );
}
