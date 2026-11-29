import type { Input } from "./InvalidTableQuarantine.schema";
/** Authored local geometry shared by quarantine rows, labels and preflight. */
export const QuarantineGeometry = {
  tableX: 110,
  incomingX: 170,
  attemptCue: 46,
  frame: { x: 100, y: 146, width: 540, height: 324 },
  row: (index: number, x = 110) => {
    return {
      x,
      y: 158 + index * 70,
      width: 520,
      height: 62,
      textX: x + 20,
      textY: 195 + index * 70,
    };
  },
  heading: { x: 110, y: 70, width: 520, fontSize: 18, maxLines: 3 },
  side: { x: 680, y: 183, width: 230, fontSize: 20, maxLines: 5 },
  reload: { x: 680, y: 390, width: 230, fontSize: 16, maxLines: 4 },
  route: { startX: 640, right: 940, bottom: 485, top: 180, endX: 922 },
} as const;

/** Committed row source identities for QuarantineTableFrame at each frame. */
export function getQuarantineCommittedSlotIds(
  input: Input,
  frame: number,
  isReplaced: boolean,
): readonly string[] {
  return (isReplaced ? input.reload.rows : input.originalRows).map(
    (_, index) => {
      return isReplaced
        ? `reload.rows.${index}.committed`
        : input.showAttempt &&
            frame >= QuarantineGeometry.attemptCue &&
            index === input.attempt.rowIndex
          ? "attempt.replacement"
          : `originalRows.${index}`;
    },
  );
}

/** Exact read-route path for QuarantineReadRoute and text clearance. */
export function buildQuarantineReadRoutePath(): string {
  const route = QuarantineGeometry.route;
  return `M${route.startX} ${route.bottom} H${route.right} V${route.top} H${route.endX}`;
}
/** Exact verdict glyph paths shared by paint and neighboring text clearance. */
export const QuarantineVerdicts = {
  failed: {
    path: "M690 330 l20 20 m0 -20 l-20 20",
    top: 330,
    bottom: 350,
    left: 690,
    bottomStrokeScale: 1,
  },
  completed: {
    path: "M690 340 l8 8 l16 -20",
    top: 328,
    bottom: 348,
    left: 690,
    // Intersection of the outer normals of (8, 8) and (16, -20),
    // expressed in half-stroke units. The retained native miter extends
    // farther down than either segment's endpoint/cap enclosure.
    bottomStrokeScale:
      (Math.SQRT1_2 + 4 / Math.sqrt(41)) / (1 - 1 / Math.sqrt(82)),
  },
} as const;
function _getVerdictPaintBounds(
  state: (typeof QuarantineVerdicts)[keyof typeof QuarantineVerdicts],
  strokeWidth: number,
) {
  const halfStroke = strokeWidth / 2;
  // Endpoint disks enclose the authored butt caps and segment edges. Only
  // the completed join escapes those disks. Round its hull outward.
  return {
    top: Math.floor((state.top - halfStroke) * 64) / 64,
    bottom:
      Math.ceil((state.bottom + halfStroke * state.bottomStrokeScale) * 64) /
      64,
    left: Math.floor((state.left - halfStroke) * 64) / 64,
  };
}
/** Smooth stroked verdict hull, including the completed tick's native miter. */
export function getQuarantineVerdictBounds(
  input: Input,
  strokeWidth: number,
): Readonly<{ top: number; bottom: number; left: number }> | undefined {
  const states = [
    ...(input.showAttempt ? [QuarantineVerdicts[input.attempt.outcome]] : []),
    ...(input.reload.performed ? [QuarantineVerdicts.completed] : []),
  ].map((state) => {
    return _getVerdictPaintBounds(state, strokeWidth);
  });
  return states.length
    ? {
        top: Math.min(
          ...states.map((state) => {
            return state.top;
          }),
        ),
        bottom: Math.max(
          ...states.map((state) => {
            return state.bottom;
          }),
        ),
        left: Math.min(
          ...states.map((state) => {
            return state.left;
          }),
        ),
      }
    : undefined;
}
