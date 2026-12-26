import { propEq } from "@avandar/utils";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getStationaryCountTextsFromInputAndLocation } from "./getStationaryCountTextsFromInputAndLocation";
import { LocationBadge } from "./LocationBadge";
import { LocationBadgeValue } from "./LocationBadgeValue";
import { LocationCountsShared } from "./LocationCountsShared/LocationCountsShared";
import type { Input } from "../MapClusterUnfold.schema";
import type { Props } from "./LocationCountsShared/LocationCountsShared.types";
import type { ReactNode } from "react";

type Location = ReturnType<typeof LocationCountsShared.getLocations>[number];
type Phase = "source" | "cluster" | "stationary";

function _getVisibleBadgeFromLocation({
  location,
  input,
  phase,
}: Readonly<{ location: Location; input: Input; phase: Phase }>) {
  const { numMembers, stationaryIndex } = location;
  const pointIndex =
    phase === "stationary"
      ? stationaryIndex
      : input.points.findIndex(propEq("id", location.id));
  if (pointIndex === undefined || (phase === "stationary" && numMembers < 2)) {
    return [];
  }
  return [
    {
      location,
      pointIndex,
      slotId: `locations.${phase}.${pointIndex}`,
      text: String(numMembers),
      envelopeTexts:
        phase === "stationary"
          ? getStationaryCountTextsFromInputAndLocation(input, location)
          : undefined,
    },
  ];
}

function _getHiddenBadgeFromLocation({
  location,
  input,
  phase,
}: Readonly<{ location: Location; input: Input; phase: Phase }>) {
  const { numMembers, stationaryIndex } = location;
  if (
    stationaryIndex === undefined ||
    (phase === "stationary" && numMembers > 1)
  ) {
    return [];
  }
  const envelopeTexts = getStationaryCountTextsFromInputAndLocation(
    input,
    location,
  );
  const text = envelopeTexts[0];
  return text === undefined
    ? []
    : [
        {
          location,
          pointIndex: stationaryIndex,
          slotId: `locations.stationary.${stationaryIndex}`,
          text,
          envelopeTexts,
        },
      ];
}

/** Draws badges and checks transient counts for `ClusterPoints`. */
export function LocationCounts({
  input,
  grouping,
  accent,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = shapes.stroke(stroke.hairline);
  const locations = LocationCountsShared.getLocations({ input, grouping });
  const phase =
    grouping === 0 ? "source" : grouping === 1 ? "cluster" : "stationary";
  const visibleBadges = locations.flatMap((location) => {
    return _getVisibleBadgeFromLocation({ location, input, phase });
  });
  // A stationary badge can appear between sampled frames, so preflight also
  // measures possible counts at its stationary position when it is hidden.
  const hiddenBadges = collector
    ? locations.flatMap((location) => {
        return _getHiddenBadgeFromLocation({ location, input, phase });
      })
    : [];
  return (
    <g>
      {visibleBadges.map((badge) => {
        return (
          <LocationBadge
            key={badge.location.id}
            {...badge}
            accent={accent}
            strokeWidth={strokeWidth}
          />
        );
      })}
      {hiddenBadges.map((badge) => {
        return (
          <LocationBadgeValue
            key={badge.slotId}
            {...badge}
            strokeWidth={strokeWidth}
            shouldPaint={false}
          />
        );
      })}
    </g>
  );
}
