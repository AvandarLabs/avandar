import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ReunionGroupCaption } from "./ReunionGroupCaption";
import { ReunionInvitation } from "./ReunionInvitation/ReunionInvitation";
import { ReunionMember } from "./ReunionMember/ReunionMember";
import type { Input } from "./VoluntaryFamilyReunion.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  groupIndex: number;
};

/** One group: its name, its invitation, and everybody in front of that. */
export function InvitationAndGroupMembers({
  accent,
  ...group
}: Readonly<Props>): ReactNode {
  const { highlight } = GraphicThemeHooks.useGraphicTokens().color;
  const { input, groupIndex } = group;
  const color = groupIndex === 0 ? accent : highlight;
  return (
    <g>
      <ReunionGroupCaption {...{ input, groupIndex }} />
      <ReunionInvitation {...group} accent={color} />
      {input.groups[groupIndex].members.map(({ id }, index) => {
        return (
          <ReunionMember key={id} {...{ ...group, index }} accent={color} />
        );
      })}
    </g>
  );
}
