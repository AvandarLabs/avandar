import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { WorkingArm } from "./WorkingArm";
import type { ConsentScene } from "./useConsentScene";
import type { ReactNode } from "react";

type Props = Pick<ConsentScene, "participant" | "worker"> & { accent: string };

/**
 * The participant beside the slips and the worker beside the contacts. An arm
 * at work takes the place of the resting one on its side.
 */
export function ReferralPeople({
  participant,
  worker,
  accent,
}: Readonly<Props>): ReactNode {
  const { accentAlt } = GraphicThemeHooks.useGraphicTokens().color;
  return (
    <g>
      <g data-person="participant">
        <PersonGlyph
          x={participant.x}
          y={participant.y}
          color={accent}
          omittedArms={participant.hand ? "right" : undefined}
        />
      </g>
      <WorkingArm
        person={participant}
        color={accent}
        data-participant-hand="turn"
      />
      <g data-person="worker">
        <PersonGlyph
          x={worker.x}
          y={worker.y}
          role="worker"
          color={accentAlt}
          omittedArms={worker.hand ? "left" : undefined}
        />
      </g>
      <WorkingArm person={worker} color={accentAlt} data-worker-hand="hold" />
    </g>
  );
}
