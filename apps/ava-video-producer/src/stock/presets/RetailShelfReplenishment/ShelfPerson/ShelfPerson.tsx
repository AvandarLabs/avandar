import { getReplacedArm } from "../../../primitives/PersonGlyph/getReplacedArm/getReplacedArm";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPersonAnchors, PERSON_SIZE } from "../shopLayout/getPersonAnchors";
import { CARRY } from "../shopLayout/shopLayout.constants";
import { getArmJoints } from "../shopMotion/getArmJoints";
import type { ShopLayout } from "../shopLayout/getShopLayout";
import type { Point } from "../shopMotion/getPointOnPath";
import type { ShelfPersonProps } from "./shelfPerson.types";
import type { ReactNode } from "react";

type Props = ShelfPersonProps & { layout: ShopLayout };

/** From an open end of the shelf to the elbow of an arm that is inside. */
const ELBOW = 14;

/** The joints of the working arm, from the shoulder to the hand. */
function _getJoints({
  role,
  pose,
  layout: { shelf, basket },
}: Readonly<Omit<Props, "color">>): Point[] {
  const { shoulder } = getPersonAnchors(pose.x);
  return role === "retailer"
    ? getArmJoints({
        shoulder,
        hand: pose.hand,
        gate: { x: shelf.right + ELBOW, opensTo: "right" },
      })
    : getArmJoints({
        shoulder,
        hand: pose.hand,
        gate: { x: shelf.left - ELBOW, opensTo: "left" },
        basket: { above: CARRY, inside: basket.units[0].y },
      });
}

/**
 * One of the two people, standing on the floor, with the arm they work with.
 * Draw the goods over both, so that an arm never hides what it carries.
 */
export function ShelfPerson({ color, ...person }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { role, pose } = person;
  const joints = _getJoints(person);
  const corners = joints.map(({ x, y }) => {
    return `${x} ${y}`;
  });
  return (
    <g>
      <PersonGlyph
        {...getPersonAnchors(pose.x).shoulder}
        size={PERSON_SIZE}
        color={color}
        role={role === "retailer" ? "worker" : "participant"}
        omittedArms={getReplacedArm({
          joints,
          size: PERSON_SIZE,
          side: role === "retailer" ? "left" : "right",
        })}
      />
      <g {...{ [`data-${role}-arm`]: "" }}>
        <SteadyShape
          shape={{ kind: "path", d: `M${corners.join(" L")}` }}
          profile={tokens.sketch.shape}
          fill="none"
          stroke={color}
          strokeWidth={Math.min(6, scales.stroke(tokens.stroke.heavy))}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </g>
  );
}
