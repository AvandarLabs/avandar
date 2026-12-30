import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { REUNION_PLACES } from "../reunionPlaces.constants";
import type { Input } from "../VoluntaryFamilyReunion.schema";
import type { ReactNode } from "react";

type Props = { input: Input; groupIndex: number; isAccepted: boolean };

const { card, groups } = REUNION_PLACES;
/** The proposal and the answer take turns in one place, never side by side. */
const ROOM = {
  width: 192,
  maxLines: 3,
  y: card.top + 26,
  bottom: card.top + card.height - 8,
};

/** What an invitation says: the proposal, or the group's answer to it. */
export function ReunionInvitationText({
  input: { invitationLabels },
  groupIndex,
  isAccepted,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const radius = GraphicThemeHooks.useGraphicShapeScales().corner(6);
  const field = isAccepted ? "acceptance" : "heading";
  const type = useRoomyType({
    step: "3xs",
    rooms: Object.values(invitationLabels).map((text) => {
      return { ...ROOM, text };
    }),
  });
  const left = groups[groupIndex].cardLeft;
  const { top, width, height } = card;
  return (
    <RoomyLabel
      {...ROOM}
      text={invitationLabels[field]}
      x={left + 14}
      type={type}
      card="surface"
      fit={{
        slotId: `invitations.${groupIndex}.${field}`,
        fieldPath: ["invitationLabels", field],
        container: { left, top, width, height, radius, stroke: 0.5 },
        unsupportedGeometry: sketch.box.roughness ? "rough-box" : undefined,
      }}
    />
  );
}
