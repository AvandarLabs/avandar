import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CONVERSATION_LAYOUT } from "../PrivateCaseConversation.constants";
import { SupporterLabel } from "./SupporterLabel";
import type { SupporterPose } from "../getConversationSceneFromFrame";
import type { Input } from "../PrivateCaseConversation.schema";
import type { SeatedRole, SeatLabel } from "../useSeatLabels";
import type { ReactNode } from "react";

type Props = {
  person: Input["people"][number];
  /** The person's place in the authored list, for text-fit reports. */
  index: number;
  seatLabels: Record<SeatedRole, SeatLabel>;
  supporter: SupporterPose;
  supporterOpacity: number;
  accent: string;
};

/** One person with their name. A role owns its seat, whatever the order. */
export function ConversationPerson({
  person,
  index,
  seatLabels,
  supporter,
  supporterOpacity,
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const { role } = person;
  const isSupporter = role === "supporter";
  const { x, y } = isSupporter ? supporter : CONVERSATION_LAYOUT.seats[role];
  return (
    <g
      data-person={person.id}
      data-space={isSupporter && supporter.isAcross ? "waiting" : "meeting"}
      opacity={isSupporter ? supporterOpacity : 1}
    >
      <PersonGlyph
        x={x}
        y={y}
        posture={isSupporter ? supporter.posture : "seated"}
        role={role === "worker" ? "worker" : "participant"}
        color={isSupporter ? color.highlight : accent}
      />
      <circle data-person-anchor={person.id} cx={x} cy={y} r={0} fill="none" />
      {role === "supporter" ? (
        <SupporterLabel label={person.label} index={index} x={x} />
      ) : (
        <PaintedFitText
          fitted={seatLabels[role].fitted}
          position={{ y: seatLabels[role].y }}
        />
      )}
    </g>
  );
}
