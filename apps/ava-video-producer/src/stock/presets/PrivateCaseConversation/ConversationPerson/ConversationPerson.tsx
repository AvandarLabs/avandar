import { Motion } from "../../../../motion";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConversationParticipant } from "./ConversationParticipant";
import type { Input } from "../PrivateCaseConversation.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  index: number;
  person: Input["people"][number];
  waitingOpacity: number;
  accent: string;
};

function _getSupporterTravel({
  frame,
  motion,
}: Readonly<{
  frame: number;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
}>) {
  const departFrame = 44;
  const travelFrames = motion.scale(40);
  return {
    travel: motion.ramp(frame, departFrame, travelFrames, motion.travel.easing),
    isInTransit: frame > departFrame && frame < departFrame + travelFrames,
  };
}

/** A role owns its seat independently of the authored array order. */
export function ConversationPerson({
  frame,
  index,
  person,
  waitingOpacity,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const isSupporter = person.role === "supporter";
  const { travel, isInTransit } = _getSupporterTravel({ frame, motion });
  const x = isSupporter
    ? Motion.mix({
        t: travel,
        from: 330,
        to: 780,
      })
    : person.role === "participant"
      ? 220
      : 460;
  const y = isSupporter
    ? 410 -
      12 * motion.ramp(frame, 36, motion.whip, motion.entrance.easing) +
      12 * motion.ramp(frame, 84, motion.whip, motion.entrance.easing)
    : 290;
  const posture =
    isSupporter && frame >= 36 && frame < 92 ? "walking" : "seated";
  return (
    <ConversationParticipant
      person={person}
      index={index}
      waitingOpacity={waitingOpacity}
      accent={accent}
      tokens={tokens}
      isSupporter={isSupporter}
      travel={travel}
      isInTransit={isSupporter && isInTransit}
      x={x}
      y={y}
      posture={posture}
    />
  );
}
