import {
  CENTER,
  ORBIT,
} from "../../graphics-networks/RadialNetwork/RadialNetwork.constants";
/** Shared endpoint positions for RadialNetwork drawing and preflight. */
export function getRadialNodes(
  spokes: readonly string[],
): Array<{ label: string; x: number; y: number }> {
  return spokes.map((label, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / spokes.length;
    return {
      label,
      x: CENTER.x + Math.cos(angle) * ORBIT.radiusX,
      y: CENTER.y + Math.sin(angle) * ORBIT.radiusY,
    };
  });
}
