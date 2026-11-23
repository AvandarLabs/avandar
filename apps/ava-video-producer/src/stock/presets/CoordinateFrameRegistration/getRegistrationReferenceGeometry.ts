/** Fixed reference paint, independent of the traveling coordinate copies. */
export type RegistrationReferenceGeometry = Readonly<{
  source: Readonly<{ x: number; y: number; radius: number }>;
  target: Readonly<{ x: number; y: number; radius: number }>;
  leader: Readonly<{ x: number; y: number }>;
}>;
/** Authored circles and leader endpoints shared by drawing and clearance. */
export function getRegistrationReferenceGeometry(
  point: Readonly<{
    x: number;
    y: number;
    targetX: number;
    targetY: number;
    index: number;
  }>,
): RegistrationReferenceGeometry {
  return {
    source: { x: 65 + point.x * 2.4, y: 185 + point.y * 2.4, radius: 5 },
    target: {
      x: 555 + point.targetX * 2.4,
      y: 185 + point.targetY * 2.4,
      radius: 10 + point.index * 2,
    },
    leader: { x: 54 + point.index * 220, y: 432 },
  };
}
