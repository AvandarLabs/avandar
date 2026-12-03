/**
 * Intrinsic text and envelope geometry shared by Batch Release preflight and
 * painters.
 */
export const BatchTextGeometry = {
  canvas: { width: 960, height: 600 },
  boundaryLineY: 200,
  envelope: {
    startY: 210,
    strideY: 200,
    width: 360,
    height: 130,
    memberY: 62,
    memberWidth: 100,
    memberHeight: 58,
  },
  intake: { x: 40, y: 64, width: 400, fontSize: 20 as const, maxLines: 2 },
  destination: {
    x: 550,
    y: 64,
    width: 370,
    fontSize: 20 as const,
    maxLines: 3,
  },
  boundary: { x: 424, y: 142, width: 152, fontSize: 14 as const, maxLines: 3 },
  label: { x: 15, y: 22, width: 330, fontSize: 14 as const, maxLines: 2 },
  release: { x: 15, y: 154, width: 330, fontSize: 14 as const, maxLines: 2 },
  member: { x: 8, y: 18, width: 84, fontSize: 12 as const, maxLines: 3 },
} as const;
