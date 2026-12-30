import { InvitationAndGroupMembers } from "./InvitationAndGroupMembers";
import { MeetingPlaceAndLabel } from "./MeetingPlaceAndLabel";
import { ReunionScenarioCaption } from "./ReunionScenarioCaption";
import { DEFAULT_INPUT } from "./VoluntaryFamilyReunion.fixtures";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./VoluntaryFamilyReunion.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * Two groups say yes to the same meeting, each on its own. Only then do they
 * walk to the canopy and greet each other.
 */
export function VoluntaryFamilyReunion({
  input = DEFAULT_INPUT,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <MeetingPlaceAndLabel input={input} />
      {input.groups.map(({ id }, groupIndex) => {
        return (
          <InvitationAndGroupMembers
            key={id}
            {...{ input, frame, accent, groupIndex }}
          />
        );
      })}
      <ReunionScenarioCaption input={input} />
    </g>
  );
}
