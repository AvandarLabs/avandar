import { SHELTER_CUES } from "../shelterCues.constants";
import { AreaRow } from "./AreaRow";
import type { ShelterLayout } from "../shelterLayout/shelterLayout.types";
import type { Input } from "../ShelterUsableAreaCapacity.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; layout: ShelterLayout };

/** How large the whole floor is, and over the ruler how much is usable. */
export function PlanWords({
  input,
  frame,
  layout,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <AreaRow {...{ input, layout }} area="gross" />
      {frame < SHELTER_CUES.usable ? undefined : (
        <AreaRow {...{ input, layout }} area="usable" />
      )}
    </g>
  );
}
