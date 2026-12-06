import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { ConversationPersonLabel } from "./ConversationPersonLabel";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../PrivateCaseConversation.schema";
import type { ReactNode } from "react";

type Props = {
  person: Input["people"][number];
  waitingOpacity: number;
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  index: number;
  isSupporter: boolean;
  travel: number;
  isInTransit: boolean;
  x: number;
  y: number;
  posture: Parameters<typeof PersonGlyph>[0]["posture"];
};

/** Paints the participant, anchor and caption at the current pose. */
export function ConversationParticipant(props: Readonly<Props>): ReactNode {
  return (
    <g
      data-person={props.person.id}
      data-space={
        props.isSupporter && props.travel === 1 ? "waiting" : "meeting"
      }
      opacity={props.isSupporter ? props.waitingOpacity : 1}
    >
      <PersonGlyph
        x={props.x}
        y={props.y}
        posture={props.posture}
        role={props.person.role === "worker" ? "worker" : "participant"}
        color={props.isSupporter ? props.tokens.color.highlight : props.accent}
      />
      <circle
        data-person-anchor={props.person.id}
        cx={props.x}
        cy={props.y}
        r={0}
        fill="none"
      />
      <ConversationPersonLabel {...props} />
    </g>
  );
}
