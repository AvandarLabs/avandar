import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCorridorRoute } from "../getCorridorRoute";
import { HABITAT_CUES } from "../habitatCues.constants";
import { CorridorLabels } from "./CorridorLabels";
import { CorridorStrip } from "./CorridorStrip";
import { CorridorTraveler } from "./CorridorTraveler";
import { HabitatPatch } from "./HabitatPatch";
import { HabitatRoad } from "./HabitatRoad";
import type { Input } from "../HabitatCorridorReconnection.schema";
import type { HabitatState } from "../useHabitatState";
import type { HabitatType } from "../useHabitatType";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  background?: string;
  input: Input;
  state: HabitatState;
  type: HabitatType;
};

/** Two patches with a road between them, and the strip that connects them. */
export function HabitatPlan({
  frame,
  accent,
  background,
  input,
  state,
  type,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const ground = background ?? color.ground;
  const { copy, decision, patches, showIllustrativeTraversal } = input;
  const points = getCorridorRoute({ input, raised: state.raised });
  return (
    <>
      <HabitatRoad
        {...{ ground, type }}
        label={copy.barrier}
        raised={state.raised}
      />
      {patches.map((patch, index) => {
        return (
          <HabitatPatch
            key={patch.id}
            {...{ accent, index, patch, type }}
            unit={copy.areaUnit}
          />
        );
      })}
      {state.laid > 0 ? (
        <CorridorStrip
          {...{ ground, points }}
          laid={state.laid}
          raised={state.raised}
          stage={decision.stage}
        />
      ) : undefined}
      <CorridorLabels {...{ frame, input, type }} />
      {showIllustrativeTraversal && frame >= HABITAT_CUES.travel ? (
        <CorridorTraveler {...{ ground, points }} progress={state.travel} />
      ) : undefined}
    </>
  );
}
