import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PERSON_SIZE, WORKER } from "../remedyLayout.constants";
import { ReachingArm } from "./ReachingArm";
import { Resident } from "./Resident";
import type { RemedyScene } from "../useRemedyScene";
import type { ReactNode } from "react";

type Props = Pick<RemedyScene, "hands"> & { accent: string };

/**
 * The resident and the worker on either side of the object. The worker only
 * handles the parts.
 */
export function RemedyPeople({ hands, accent }: Readonly<Props>): ReactNode {
  const { accentAlt } = GraphicThemeHooks.useGraphicTokens().color;
  return (
    <g>
      <Resident {...{ hands, accent }} />
      <g data-person="worker">
        <PersonGlyph
          {...WORKER}
          size={PERSON_SIZE}
          role="worker"
          color={accentAlt}
          omittedArms={hands.repair ? "left" : undefined}
        />
      </g>
      <ReachingArm
        shoulder={WORKER}
        side="left"
        hand={hands.repair}
        color={accentAlt}
        data-repair-hand="worker"
      />
    </g>
  );
}
