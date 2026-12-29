import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SHELTER_CUES, SHELTER_FADE_ENDS } from "../shelterCues.constants";
import { AccountStep } from "./AccountStep";
import { ResultBox } from "./ResultBox";
import { RoleRow } from "./RoleRow";
import { FLOOR_ROLES } from "./roles.constants";
import type { ShelterLayout } from "../shelterLayout/shelterLayout.types";
import type { Input } from "../ShelterUsableAreaCapacity.schema";
import type { ShelterPaints } from "../useShelterPaints";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  layout: ShelterLayout;
  paints: ShelterPaints;
};

/** The steps that fade in, with the frames they start and end on. */
const FADING_STEPS = [
  {
    account: "benchmark",
    cue: SHELTER_CUES.benchmark,
    last: SHELTER_FADE_ENDS.benchmark,
  },
  {
    account: "capacity",
    cue: SHELTER_CUES.places,
    last: SHELTER_FADE_ENDS.places,
  },
  {
    account: "demand",
    cue: SHELTER_CUES.registered,
    last: SHELTER_FADE_ENDS.registered,
  },
] as const;
const RESULTS = ["shortfall", "spare"] as const;

/**
 * One row for each step from the floor to the places, all figures in one
 * column: the roles, the area for each place, the places, the people, and
 * who has none or what is left.
 */
export function AccountTable({
  input,
  frame,
  layout,
  paints,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {FLOOR_ROLES.map((role) => {
        return (
          <RoleRow key={role} {...{ role, input, frame, layout, paints }} />
        );
      })}
      {FADING_STEPS.map(({ account, cue, last }) => {
        return (
          <CueFadeIn
            key={account}
            data-account={account}
            {...{ frame, cue, last }}
            step="reveal"
          >
            <AccountStep {...{ account, input, layout }} />
          </CueFadeIn>
        );
      })}
      {RESULTS.map((result) => {
        return frame < SHELTER_CUES[result] ? undefined : (
          <g key={result} data-account={result}>
            <ResultBox
              result={result}
              room={layout.accounts[result]}
              color={paints.box}
            />
            <AccountStep {...{ input, layout }} account={result} />
          </g>
        );
      })}
    </g>
  );
}
