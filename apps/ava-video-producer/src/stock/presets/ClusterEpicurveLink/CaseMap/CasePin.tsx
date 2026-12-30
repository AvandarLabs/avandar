import { CaseNumber } from "../CaseNumber";
import { PIN_RADIUS } from "../clusterPlaces.constants";
import { useCaseColors } from "../useCaseColors";
import type { ReactNode } from "react";

type Props = {
  id: string;
  /** The place of the case in the list. */
  index: number;
  /** Its middle. */
  x: number;
  y: number;
  /** How far the case was found. */
  light: number;
  accent: string;
};

/** One case on the map, with its number. */
export function CasePin({
  id,
  index,
  x,
  y,
  light,
  accent,
}: Readonly<Props>): ReactNode {
  const { fill, ink } = useCaseColors({ accent, on: "surface" })(light);
  const bounds = {
    x: x - PIN_RADIUS,
    y: y - PIN_RADIUS,
    width: 2 * PIN_RADIUS,
    height: 2 * PIN_RADIUS,
  };
  return (
    <g>
      <circle data-map-case={id} cx={x} cy={y} r={PIN_RADIUS} fill={fill} />
      <CaseNumber mark="pin" color={ink} {...{ index, bounds }} />
    </g>
  );
}
