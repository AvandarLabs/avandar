import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { ExpertiseParticipantLabels } from "../ExpertiseParticipantLabels/ExpertiseParticipantLabels";
import { ExpertiseDemonstrationLabel } from "./ExpertiseDemonstrationLabel/ExpertiseDemonstrationLabel";
import { ExpertiseToolContact } from "./ExpertiseToolContact/ExpertiseToolContact";
import type { Motion } from "../../../../motion";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../ExpertiseRoleExchange.schema";
import type { ReactNode } from "react";

type Props = {
  person: Input["people"][number];
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  frame: number;
  index: number;
  input: Input;
  x: number;
  accent: string;
  handX: ReturnType<typeof Motion.mix>;
  handY: ReturnType<typeof Motion.mix>;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  isExpert: boolean;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  transfer: boolean;
};

/** Renders the person id with authored geometry. */
export function ExpertiseParticipantBody(props: Readonly<Props>): ReactNode {
  const {
    person,
    motion,
    frame,
    index,
    input,
    x,
    accent,
    handX,
    handY,
    tokens,
    isExpert,
    scales,
    transfer,
  } = props;
  return (
    <g
      key={person.id}
      data-person-id={person.id}
      opacity={motion.reveal(frame, 12 + index * motion.stagger.list)}
    >
      <ExpertiseParticipantLabels index={index} input={input} />
      <PersonGlyph x={x} y={290} size={72} color={accent} />
      <ExpertiseToolContact
        person={person}
        x={x}
        accent={accent}
        handX={handX}
        handY={handY}
        tokens={tokens}
        isExpert={isExpert}
        scales={scales}
        transfer={transfer}
      />
      <ExpertiseDemonstrationLabel
        motion={motion}
        frame={frame}
        index={index}
        isExpert={isExpert}
      />
    </g>
  );
}
