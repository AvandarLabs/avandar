import { REUNION_PLACES } from "../reunionPlaces.constants";
import { useReunionPose } from "../useReunionPose";
import { ReunionMemberArms } from "./ReunionMemberArms";
import { ReunionMemberBody } from "./ReunionMemberBody";
import { ReunionMemberCaption } from "./ReunionMemberCaption";
import type { Input } from "../VoluntaryFamilyReunion.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  groupIndex: number;
  index: number;
  frame: number;
  accent: string;
};

/** One person, the same from the first frame to the greeting. */
export function ReunionMember({
  accent,
  ...member
}: Readonly<Props>): ReactNode {
  const { input, groupIndex, index } = member;
  const pose = useReunionPose(member);
  return (
    <g
      data-member={input.groups[groupIndex].members[index].id}
      data-x={pose.x}
      data-y={REUNION_PLACES.person}
    >
      <ReunionMemberBody {...{ pose, accent }} />
      <ReunionMemberArms {...{ pose, accent }} />
      {input.showMemberLabels ? (
        <ReunionMemberCaption {...{ input, groupIndex, index }} x={pose.x} />
      ) : undefined}
    </g>
  );
}
