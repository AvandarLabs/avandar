import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../VoluntaryFamilyReunion.schema";

function _getMemberSlotIds(input: Readonly<Input>): string[] {
  if (!input.showMemberLabels) {
    return [];
  }
  return input.groups.flatMap((group, groupIndex) => {
    return group.members.map((_member, index) => {
      return `groups.${groupIndex}.members.${index}.label`;
    });
  });
}

function _getMemberRelations(
  memberIds: readonly string[],
): StockTextNeighbors[] {
  return memberIds.map((slotId, index) => {
    return {
      slotId,
      left: index > 0 ? [memberIds[index - 1]] : undefined,
      right: index + 1 < memberIds.length ? [memberIds[index + 1]] : undefined,
      below: ["scenarioCaption"],
    };
  });
}

/**
 * Returns symmetric text-to-text clearance relations across headings,
 * invitation cards, optional moving member labels, and the scenario caption.
 */
export function getReunionClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const memberIds = _getMemberSlotIds(input);
  return [
    { slotId: "meetingLabel", below: ["groups.0.label", "groups.1.label"] },
    {
      slotId: "groups.0.label",
      above: ["meetingLabel"],
      right: ["groups.1.label"],
    },
    {
      slotId: "groups.1.label",
      above: ["meetingLabel"],
      left: ["groups.0.label"],
    },
    { slotId: "invitations.0.heading", below: ["invitations.0.acceptance"] },
    { slotId: "invitations.0.acceptance", above: ["invitations.0.heading"] },
    { slotId: "invitations.1.heading", below: ["invitations.1.acceptance"] },
    { slotId: "invitations.1.acceptance", above: ["invitations.1.heading"] },
    ..._getMemberRelations(memberIds),
    {
      slotId: "scenarioCaption",
      above: memberIds.length ? memberIds : undefined,
    },
  ];
}
