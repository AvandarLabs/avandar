import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PracticeStrip } from "../PracticeStrip/PracticeStrip";
import { LearnerWithLockerArm } from "./LearnerWithLockerArm";
import { SupportGesture } from "./SupportGesture";
import type { getRehearsalFromFrame } from "../getRehearsalFromFrame";
import type { Input } from "../SchoolTransitionRehearsal.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  scene: ReturnType<typeof getRehearsalFromFrame>;
  accent: string;
};

/**
 * The learner handles the locker and holds an optional authored practice strip.
 */
export function PracticePeople({
  input,
  scene,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { learnerX, companionX, finalStep } = scene;
  return (
    <g>
      <PersonGlyph
        x={companionX}
        y={390}
        color={tokens.color.accentAlt}
        omittedArms="right"
      />
      <circle
        data-companion=""
        cx={companionX}
        cy={376}
        r={7}
        fill={tokens.color.accentAlt}
      />
      <SupportGesture
        support={input.finalStepSupport}
        companionX={companionX}
        finalStep={finalStep}
      />
      <LearnerWithLockerArm scene={scene} accent={accent} />
      <PracticeStrip input={input} learnerX={learnerX} accent={accent} />
    </g>
  );
}
