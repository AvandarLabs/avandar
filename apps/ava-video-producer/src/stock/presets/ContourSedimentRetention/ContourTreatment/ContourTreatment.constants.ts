import { HILL_GRADIENT } from "../sedimentScene/getHillYFromX";
import { TREATMENT } from "../sedimentScene/sedimentScene.constants";

const { width, height } = TREATMENT;

/** How much lower the slope is under the downhill side of the treatment. */
const DROP = width * HILL_GRADIENT;

/** A stone's cut corner. */
const CHAMFER = 2;

type Stone = {
  left: number;
  right: number;
  /** Top and bottom over the foot of the uphill face. */
  top: number;
  bottom: number;
  /** How far the top is set back from the downhill side. */
  setback?: number;
};

/** A stone whose courses lie along the slope. */
function _getStonePath({
  left,
  right,
  top,
  bottom,
  setback = 0,
}: Readonly<Stone>): string {
  const at = ([x, y]: readonly [number, number]) => {
    return `${x} ${y + x * HILL_GRADIENT}`;
  };
  return [
    `M${at([left, bottom - CHAMFER])}`,
    `L${at([left, top + CHAMFER])}`,
    `L${at([left + CHAMFER, top])}`,
    `L${at([right - setback - CHAMFER, top])}`,
    `L${at([right - setback, top + CHAMFER])}`,
    `L${at([right, bottom - CHAMFER])}`,
    `L${at([right - CHAMFER, bottom])}`,
    `L${at([left + CHAMFER, bottom])}Z`,
  ].join("");
}

/**
 * Three courses of stones, stepped back on the downhill side. Coordinates are
 * relative to the treatment's top left corner. Drawn by `ContourTreatment`.
 */
export const STONE_BUND_PATHS: readonly string[] = [
  { left: 0, right: 13, top: 29, bottom: height },
  { left: 13, right: width, top: 29, bottom: height },
  { left: 0, right: 9, top: 14, bottom: 29 },
  { left: 9, right: width, top: 14, bottom: 29 },
  // Its highest corner is the treatment's top.
  {
    left: 0,
    right: 17,
    top: -CHAMFER * HILL_GRADIENT,
    bottom: 14,
    setback: 4,
  },
].map(_getStonePath);

/**
 * A planted strip: blades of grass over their shared root block. Coordinates
 * are relative to the treatment's top left corner. Drawn by
 * `ContourTreatment`.
 */
export const VEGETATED_STRIP_PATHS: readonly string[] = [
  `M0 ${height}V0L4 15L7 3L10.5 17L13.5 1L17 18L20 5L22 17L${width} 9V${height + DROP}Z`,
];
