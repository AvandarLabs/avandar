import { LocationCounts } from "../LocationCounts/LocationCounts";
import { PointFade } from "../PointFade";
import { ClusterPoint } from "./ClusterPoint";
import { PlaceKeys } from "./PlaceKeys";
import { PointOrigins } from "./PointOrigins";
import type { Input } from "../MapClusterUnfold.schema";
import type { ClusterScene } from "../useClusterScene/useClusterScene";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  scene: ClusterScene;
  accent: string;
};

/**
 * Every point on its straight course between its own place and the middle of
 * its group, under the counts of the places that hold several.
 */
export function ClusterPoints({
  input,
  frame,
  scene,
  accent,
}: Readonly<Props>): ReactNode {
  const { points } = input;
  const { places, keys, paint, keySize, phase } = scene;
  const fade = { frame, numPoints: points.length };
  return (
    <g>
      {phase.name === "apart" ? undefined : (
        <PointOrigins {...{ points, paint }} />
      )}
      {points.map((point, index) => {
        const { place } = places.find((other) => {
          return other.place.members.includes(index);
        })!;
        return (
          <PointFade key={point.id} {...fade} index={index}>
            <ClusterPoint {...{ point, index, place, paint, keySize }} />
          </PointFade>
        );
      })}
      <LocationCounts {...{ input, frame, scene, accent }} />
      {keys.map((entry) => {
        const [first] = entry.place.members;
        return (
          <PointFade key={points[first].id} {...fade} index={first}>
            <PlaceKeys {...{ ...entry, paint, keySize }} />
          </PointFade>
        );
      })}
    </g>
  );
}
