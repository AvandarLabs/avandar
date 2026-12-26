import { Motion } from "../../../../motion";
import { getArmPathFromShoulder } from "../../../primitives/PersonGlyph/getArmPathFromShoulder/getArmPathFromShoulder";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FRACTION_PLACES } from "../fractionPlaces.constants";
import type { ReactNode } from "react";

type Point = { x: number; y: number };

type Props = {
  accent: string;
  /** Where the hand touches the material, from its middle. */
  contact: Point;
  /** The middle of the material. */
  desk: Point;
  /** How far the hand has come to the material. */
  reach: number;
  shoulder: Point;
};

const { size } = FRACTION_PLACES.learner;
/** Where the hand hangs, from the shoulder. */
const REST = { x: -16, y: 10 };

/** The left arm of a learner, at rest or with its hand on the material. */
export function LearnerArm({
  accent,
  contact,
  desk,
  reach,
  shoulder,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { x, y } = shoulder;
  const hand = {
    x: Motion.mix({ t: reach, from: x + REST.x, to: desk.x + contact.x }),
    y: Motion.mix({ t: reach, from: y + REST.y, to: desk.y + contact.y }),
  };
  const d = getArmPathFromShoulder({ shoulder, hand, size, side: "left" });
  return (
    <SteadyShape
      shape={{ kind: "path", d }}
      profile={sketch.shape}
      stroke={accent}
      strokeWidth={useCappedStroke("emphasis")}
    />
  );
}
