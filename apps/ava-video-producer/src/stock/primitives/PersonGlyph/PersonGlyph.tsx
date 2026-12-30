import { isDefined } from "@avandar/utils";
import { match } from "ts-pattern";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PersonRoles, type PersonRole } from "./PersonRoles";
import type { ReactNode } from "react";
/** A person's line weight before the theme's line weight scales it. */
const PERSON_STROKE = 2.5;
type Props = {
  x: number;
  y: number;
  size?: number;
  posture?: "standing" | "seated" | "walking";
  role?: PersonRole;
  /** Defaults to the theme's positive colour. */
  color?: string;
  /**
   * Arms to leave out because the scene paints them itself, for example one
   * that reaches for a tool. Leave an arm out on exactly the frames its
   * replacement is painted, so that the person always has two. Sides are those
   * of the drawing, before any transform around it.
   */
  omittedArms?: "left" | "right" | "both";
};
type Posture = {
  /** Drawn under the arms. */
  body: string;
  leftHand: string;
  rightHand: string;
  /** Drawn over the arms, where the body does not hold them already. */
  legs?: string;
};
const POSTURES: { standing: Posture; seated: Posture; walking: Posture } = {
  standing: {
    body: "M0 -4 V12",
    leftHand: "-10 5",
    rightHand: "10 5",
    legs: "M0 12 L-7 25 M0 12 L7 25",
  },
  seated: {
    body: "M0 -4 V9 H12 V24 M0 9 L-8 14 V24",
    leftHand: "-10 3",
    rightHand: "11 4",
  },
  walking: {
    body: "M0 -4 L-3 11",
    leftHand: "-11 7",
    rightHand: "10 -2",
    legs: "M-3 11 L-12 23 M-3 11 L10 18",
  },
};
/** The body, the arms that are not left out, and the legs, as one path. */
function _getFigurePath({
  posture,
  omittedArms,
}: Readonly<
  Required<Pick<Props, "posture">> & Pick<Props, "omittedArms">
>): string {
  const { body, leftHand, rightHand, legs } = POSTURES[posture];
  const arms = match(omittedArms)
    .with(undefined, () => {
      return `M${leftHand} L0 0 L${rightHand}`;
    })
    .with("left", () => {
      return `M0 0 L${rightHand}`;
    })
    .with("right", () => {
      return `M${leftHand} L0 0`;
    })
    .with("both", () => {
      return undefined;
    })
    .exhaustive();
  return [body, arms, legs].filter(isDefined).join(" ");
}
function _validatePresentation({
  x,
  y,
  size,
  posture,
  role,
}: Readonly<Required<Omit<Props, "color" | "omittedArms">>>): void {
  if (
    ![x, y, size].every(Number.isFinite) ||
    size < 8 ||
    size > 160 ||
    !(posture in POSTURES) ||
    !PersonRoles.isValid(role)
  ) {
    throw new Error(
      "Person glyph placement, size, posture or role is unsupported.",
    );
  }
}
/** Neutral local person shapes encode only authored posture and role badges. */
export function PersonGlyph({
  x,
  y,
  size = 48,
  posture = "standing",
  role = "participant",
  color,
  omittedArms,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  _validatePresentation({ x, y, size, posture, role });
  const ink = color ?? tokens.color.positive;
  return (
    <g
      transform={`translate(${x} ${y}) scale(${size / 48})`}
      stroke={ink}
      strokeWidth={scales.stroke(PERSON_STROKE)}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      <circle
        cx={0}
        cy={-14}
        r={7}
        fill={ink}
        fillOpacity={scales.wash(tokens.alpha.tint)}
      />
      <path d={_getFigurePath({ posture, omittedArms })} />
      {role === "facilitator" ? <path d="M16 -17 h9 M20 -21 v8" /> : null}
      {role === "worker" ? <path d="M9 8 h10 v8 H9 Z M12 8 V5 h4 v3" /> : null}
    </g>
  );
}
