import { Motion } from "../../../motion";
import { getArmPathFromShoulder } from "../../primitives/PersonGlyph/getArmPathFromShoulder";
import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneText } from "./SceneText";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./FractionMaterialTranslation.schema";
import type { ReactNode } from "react";

type Props = {
  index: number;
  input: Input;
  representation: Input["representations"][number];
  initialX: number;
  frame: number;
  accent: string;
};

type Learner = Readonly<
  Pick<Props, "input" | "representation" | "initialX" | "frame">
>;

/** The size every learner is drawn at. */
const SIZE = 64;
/** The learner's shoulder is this high. */
const SHOULDER_Y = 270;

/** Where the hand touches the material, from the first contact at 0 to 1. */
function _getMaterialContact({
  learner: { input, representation, initialX },
  progress,
}: Readonly<{ learner: Omit<Learner, "frame">; progress: number }>): {
  contactX: number;
  contactY: number;
} {
  const firstCenter = -96 + 96 / input.fraction.denominator;
  const contactX =
    representation.material === "folded-paper"
      ? initialX - 96
      : initialX +
        (representation.material === "counters"
          ? Motion.mix({ t: progress, from: -82, to: firstCenter })
          : firstCenter);
  const contactY =
    representation.material === "folded-paper"
      ? 306
      : representation.material === "counters"
        ? 330 + Motion.mix({ t: progress, from: -36, to: 0 }) - 8
        : 352 - 44 * progress;
  return { contactX, contactY };
}

/**
 * The learner's arm, on the material while the hand works it. The arm on the
 * side of the hand moves, and the one that takes hold of the material keeps it.
 */
function _getArm({
  learner,
  learnerX,
  motion,
}: Readonly<{ learner: Learner; learnerX: number; motion: VideoMotion }>): {
  side: "left" | "right";
  path: string;
} {
  const { frame } = learner;
  const handReach =
    motion.ramp(frame, 30, motion.chip) *
    (1 - motion.ramp(frame, 84, motion.press.duration));
  const { contactX, contactY } = _getMaterialContact({
    learner,
    progress: motion.ramp(frame, 36, motion.scale(48), motion.travel.easing),
  });
  const hand = {
    x: Motion.mix({ t: handReach, from: learnerX + 18, to: contactX }),
    y: Motion.mix({ t: handReach, from: 282, to: contactY }),
  };
  const firstContact = _getMaterialContact({ learner, progress: 0 });
  const sideX = handReach === 1 ? firstContact.contactX : hand.x;
  const side = sideX < learnerX ? "left" : "right";
  const shoulder = { x: learnerX, y: SHOULDER_Y };
  return {
    side,
    path: getArmPathFromShoulder({ shoulder, hand, size: SIZE, side }),
  };
}

/** Draws the FractionLearner group with fixed authored geometry. */
export function FractionLearner({
  input,
  representation,
  index,
  initialX,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const learnerX = initialX - 60;
  const arm = _getArm({
    learner: { input, representation, initialX, frame },
    learnerX,
    motion,
  });
  return (
    <>
      <SceneText
        text={representation.learnerLabel}
        fieldPath={["representations", index, "learnerLabel"]}
        anchor="middle"
        slot={[initialX, 162, 230, 14, 2]}
      />
      <g data-fraction-learner={representation.id}>
        <PersonGlyph
          x={learnerX}
          y={SHOULDER_Y}
          size={SIZE}
          color={accent}
          omittedArms={arm.side}
        />
        <SketchedShape
          shape={{ kind: "path", d: arm.path }}
          profile={tokens.sketch.shape}
          data-material-hand={representation.id}
          fill="none"
          stroke={accent}
          strokeWidth={scales.stroke(tokens.stroke.emphasis)}
        />
      </g>
    </>
  );
}
