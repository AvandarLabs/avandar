import { Motion } from "../../../motion";
import {
  getBufferMapPoint,
  getBufferResultPoint,
} from "./getBufferMapGeometry";
import type { Input } from "./DistanceBufferEnvelope.schema";
/**
 * Transfer corridor clears source labels before entering the inclusion rail.
 */
export function getBufferTransferPointFromLocation({
  location,
  ledgerIndex,
  progress,
}: Readonly<{
  location: Input["locations"][number];
  ledgerIndex: number;
  progress: number;
}>): {
  x: number;
  y: number;
} {
  const source = getBufferMapPoint(location);
  const points = [
    { x: source.cx, y: source.cy },
    { x: 424, y: source.cy },
    { x: 424, y: 260 },
    { x: 700, y: 260 },
    getBufferResultPoint(ledgerIndex),
  ];
  const segment = Math.min(3, Math.floor(progress * 4)),
    segmentProgress = progress === 1 ? 1 : progress * 4 - segment;
  return {
    x: Motion.mix({
      t: segmentProgress,
      from: points[segment].x,
      to: points[segment + 1].x,
    }),
    y: Motion.mix({
      t: segmentProgress,
      from: points[segment].y,
      to: points[segment + 1].y,
    }),
  };
}
