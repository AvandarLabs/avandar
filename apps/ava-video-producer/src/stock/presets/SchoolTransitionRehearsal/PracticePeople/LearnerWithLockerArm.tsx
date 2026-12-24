import { Motion } from "../../../../motion";
import { getReplacedArm } from "../../../primitives/PersonGlyph/getReplacedArm";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { getRehearsalFromFrame } from "../getRehearsalFromFrame";
import type { ReactNode } from "react";

type Props = {
  scene: ReturnType<typeof getRehearsalFromFrame>;
  accent: string;
};

/** The height of the learner's shoulder. */
const SHOULDER_Y = 390;

/** Keeps the learner's hand on the moving locker door without clamping. */
function _getLockerHand({
  learnerX,
  doorWidth,
  touch,
}: Readonly<Props["scene"]>): { x: number; y: number } {
  return {
    x: Motion.mix({
      t: touch,
      from: learnerX + 12,
      to: 345 + doorWidth - 8,
    }),
    y: Motion.mix({ t: touch, from: 402, to: 305 }),
  };
}

/** The learner, whose right arm works the locker door. */
export function LearnerWithLockerArm({
  scene,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const x = scene.learnerX;
  const hand = _getLockerHand(scene);
  // The hand passes the learner's face on its way to and from the door.
  const replacedArm = getReplacedArm({
    joints: [{ x, y: SHOULDER_Y }, hand],
    size: 48,
    side: "right",
  });
  return (
    <>
      <PersonGlyph
        x={x}
        y={SHOULDER_Y}
        color={accent}
        omittedArms={replacedArm}
      />
      <circle data-learner="" cx={x} cy={376} r={7} fill={accent} />
      <g data-locker-hand="">
        <SketchedShape
          shape={{
            kind: "line",
            x1: x,
            y1: SHOULDER_Y,
            x2: hand.x,
            y2: hand.y,
          }}
          profile={tokens.sketch.shape}
          stroke={accent}
          strokeWidth={scales.stroke(tokens.stroke.emphasis)}
        />
      </g>
    </>
  );
}
