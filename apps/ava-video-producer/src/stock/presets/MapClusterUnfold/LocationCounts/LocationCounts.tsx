import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { PointFade } from "../PointFade";
import { getStationaryCountTextsFromInputAndLocation } from "./getStationaryCountTextsFromInputAndLocation";
import { LocationBadge } from "./LocationBadge";
import { LocationBadgeValue } from "./LocationBadgeValue";
import type { Input } from "../MapClusterUnfold.schema";
import type { ClusterScene } from "../useClusterScene/useClusterScene";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  scene: ClusterScene;
  accent: string;
};
type Entry = ClusterScene["places"][number];

/** Names a count by what its place holds on this frame. */
function _getSlotFromEntry({
  entry: { place },
  phaseName,
}: Readonly<{ entry: Entry; phaseName: ClusterScene["phase"]["name"] }>) {
  const [first] = place.members;
  const { stationaryIndex } = place;
  if (phaseName === "apart" || phaseName === "together") {
    const phase = phaseName === "apart" ? "source" : "cluster";
    return { slotId: `locations.${phase}.${first}`, pointIndex: first };
  }
  return stationaryIndex === undefined
    ? { slotId: `locations.moving.${first}`, pointIndex: first }
    : {
        slotId: `locations.stationary.${stationaryIndex}`,
        pointIndex: stationaryIndex,
      };
}

/** The counts that show, each with what its slot may hold. */
function _getVisibleCounts({
  places,
  phaseName,
  input,
}: Readonly<{
  places: readonly Entry[];
  phaseName: ClusterScene["phase"]["name"];
  input: Input;
}>) {
  return places.flatMap((entry) => {
    const { place, count } = entry;
    const slot = _getSlotFromEntry({ entry, phaseName });
    const isStationary = slot.slotId.startsWith("locations.stationary");
    return count
      ? [
          {
            ...slot,
            first: place.members[0],
            location: count,
            text: String(place.members.length),
            envelopeTexts: isStationary
              ? getStationaryCountTextsFromInputAndLocation(input, place)
              : undefined,
          },
        ]
      : [];
  });
}

/** The counts a place that never moves may show between sampled frames. */
function _getHiddenCounts({
  scene: { places, phase },
  input,
}: Readonly<Pick<Props, "scene" | "input">>) {
  const isResting = phase.name === "apart" || phase.name === "together";
  return places.flatMap(({ place, count }) => {
    const { stationaryIndex } = place;
    if (stationaryIndex === undefined || (!isResting && count)) {
      return [];
    }
    const envelopeTexts = getStationaryCountTextsFromInputAndLocation(
      input,
      place,
    );
    const [text] = envelopeTexts;
    return text === undefined
      ? []
      : [
          {
            location: count ?? place,
            pointIndex: stationaryIndex,
            slotId: `locations.stationary.${stationaryIndex}`,
            text,
            envelopeTexts,
          },
        ];
  });
}

/** Draws badges and checks transient counts for `ClusterPoints`. */
export function LocationCounts({
  input,
  frame,
  scene,
  accent,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const { places, phase, paint } = scene;
  const strokeWidth = paint.lineWidth;
  const counts = _getVisibleCounts({ places, phaseName: phase.name, input });
  // A stationary badge can appear between sampled frames, so preflight also
  // measures possible counts at its stationary position when it is hidden.
  const hiddenCounts = collector ? _getHiddenCounts({ scene, input }) : [];
  return (
    <g>
      {counts.map(({ first, ...count }) => {
        return (
          <PointFade
            key={input.points[first].id}
            {...{ frame, index: first, numPoints: input.points.length }}
          >
            <LocationBadge {...{ ...count, accent, strokeWidth, paint }} />
          </PointFade>
        );
      })}
      {hiddenCounts.map((hidden) => {
        return (
          <LocationBadgeValue
            key={hidden.slotId}
            {...{ ...hidden, strokeWidth }}
            shouldPaint={false}
          />
        );
      })}
    </g>
  );
}
