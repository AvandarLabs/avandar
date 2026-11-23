import { propEq } from "@avandar/utils";
import {
  getGeospatialCircleRegion,
  getGeospatialRawSlot,
} from "../geospatial/geospatialTextSlots";
import { getClusterPointPositionFromPoint } from "./getClusterPointPositionFromPoint";
import { LocationCountsShared } from "./LocationCounts/LocationCountsShared/LocationCountsShared";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  SingleLineTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./MapClusterUnfold.schema";

type Location = ReturnType<typeof LocationCountsShared.getLocations>[number];
/** All endpoint badges and conservative stationary conditional count states. */
export function getMapClusterLocationSlots(
  input: Input,
  theme: ResolvedVideoTheme,
): readonly TextSlot[] {
  const endpoints = ([0, 1] as const).flatMap((grouping) => {
    return LocationCountsShared.getLocations({ input, grouping }).map(
      (location) => {
        return _slot(input, theme, location, grouping);
      },
    );
  });
  const stationary = LocationCountsShared.getLocations({
    input,
    grouping: 0,
  }).filter((location) => {
    return location.hasStationaryMember;
  });
  return [
    ...endpoints,
    ...stationary.flatMap((location) => {
      const range = _getCountRange(input, location);
      if (range.maximum < 2) {
        return [];
      }
      const minimum = Math.max(2, range.minimum);
      return [
        {
          ..._slot(input, theme, location, 0.5),
          text: String(minimum),
          envelopeTexts: Array.from(
            { length: range.maximum - minimum + 1 },
            (_, index) => {
              return String(index + minimum);
            },
          ),
        },
      ];
    }),
  ];
}
function _getCountRange(
  input: Input,
  location: Location,
): Readonly<{ minimum: number; maximum: number }> {
  const positions = input.points.map((point) => {
    const cluster = input.clusters.find(propEq("id", point.clusterId))!;
    return [
      getClusterPointPositionFromPoint({ point, cluster, grouping: 0 }),
      getClusterPointPositionFromPoint({ point, cluster, grouping: 1 }),
    ] as const;
  });
  const minimum = positions.filter(([source, target]) => {
    return (
      source.isStationary &&
      source.x === location.x &&
      source.y === location.y &&
      target.x === location.x &&
      target.y === location.y
    );
  }).length;
  // Monotone finite interpolation cannot escape either endpoint interval.
  // Axis intervals deliberately retain uncertain correlated coincidences.
  const candidates = positions.filter(([source, target]) => {
    return (
      !source.isStationary &&
      location.x >= Math.min(source.x, target.x) &&
      location.x <= Math.max(source.x, target.x) &&
      location.y >= Math.min(source.y, target.y) &&
      location.y <= Math.max(source.y, target.y)
    );
  }).length;
  return { minimum, maximum: minimum + candidates };
}

function _slot(
  input: Input,
  theme: ResolvedVideoTheme,
  location: Location,
  grouping: number,
): SingleLineTextSlot {
  const circle = getGeospatialCircleRegion(theme, location.x, location.y, 14);
  const inset =
    (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2;
  const x = Math.max(circle.x, 48 + inset);
  const y = Math.max(circle.y, 140 + inset);
  const slotId = getMapClusterLocationSlotId(input, location, grouping);
  return getGeospatialRawSlot(theme, {
    item: "map-cluster-unfold",
    slotId,
    fieldPath: ["points", Number(slotId.split(".").at(-1))],
    text: String(location.numMembers),
    x: location.x,
    y: location.y + 4,
    width: 28,
    anchor: "middle",
    inheritedFamily: true,
    availableBounds: {
      x,
      y,
      width: Math.min(circle.x + circle.width, 528 - inset) - x,
      height: Math.min(circle.y + circle.height, 500 - inset) - y,
    },
    unsupportedGeometry:
      theme.semantic.sketch.shape.roughness ||
      theme.semantic.sketch.box.roughness
        ? "rough-shape"
        : undefined,
  });
}
/** Matches each painted badge to its intrinsic endpoint or stationary slot. */
export function getMapClusterLocationSlotId(
  input: Input,
  location: Pick<Location, "id" | "stationaryIndex">,
  grouping: number,
): string {
  if (grouping === 0 || grouping === 1) {
    return `locations.${grouping === 0 ? "source" : "cluster"}.${input.points.findIndex(propEq("id", location.id))}`;
  }
  const index = location.stationaryIndex;
  if (index === undefined) {
    throw new Error("Missing stationary location text slot");
  }
  return `locations.stationary.${index}`;
}
