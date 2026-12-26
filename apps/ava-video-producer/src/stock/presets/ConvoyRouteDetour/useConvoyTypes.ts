import { prop } from "@avandar/utils";
import { useThemedType } from "./useThemedType";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./ConvoyRouteDetour.schema";

/** The rooms of the labels, from their usual first baselines. */
export const CONVOY_ROOMS = {
  /** What the graphic shows, at the top. */
  caption: { y: 38, bottom: 78, width: 880, maxLines: 3 },
  /** The names of the three places, in a rail under the caption. */
  rail: { y: 95, bottom: 146, width: 245, maxLines: 3 },
  /** The names of the closure and of both roads, under the map. */
  key: { y: 505, bottom: 594, width: 270, maxLines: 3 },
} as const;

function _getRooms({
  kind,
  texts,
}: Readonly<{ kind: keyof typeof CONVOY_ROOMS; texts: readonly string[] }>) {
  return texts.map((text) => {
    return { ...CONVOY_ROOMS[kind], text };
  });
}

/**
 * The size the theme gives each group of labels, as far as all labels of a
 * group have room. Read by `ConvoyCopy`.
 */
export function useConvoyTypes(
  input: Input,
): Record<keyof typeof CONVOY_ROOMS, RoomyType> {
  const routeLabels = input.showRouteLabels
    ? input.routes.map(prop("label"))
    : [];
  return {
    caption: useThemedType({
      step: "md",
      rooms: _getRooms({ kind: "caption", texts: [input.scenarioCaption] }),
    }),
    rail: useThemedType({
      step: "xs",
      rooms: _getRooms({ kind: "rail", texts: Object.values(input.locations) }),
    }),
    key: useThemedType({
      step: "xs",
      rooms: _getRooms({
        kind: "key",
        texts: [input.obstruction.label, ...routeLabels],
      }),
    }),
  };
}
