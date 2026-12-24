import { getLetterReachFromLayout } from "../../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MAP_PLOT, POINT_MARK } from "../MapClusterUnfold.constants";
import { getClusterPhase } from "./getClusterPhase";
import { getClusterPlaces } from "./getClusterPlaces";
import { getRestLayout } from "./getRestLayout";
import { useClusterPaint } from "./useClusterPaint";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../MapClusterUnfold.schema";
import type { ClusterPhase } from "./getClusterPhase";
import type { ClusterPlace } from "./getClusterPlaces";
import type { CountPlace, RestPlace } from "./getRestLayout";
import type { ClusterPaint } from "./useClusterPaint";

/** Everything on the map on one frame. */
export type ClusterScene = {
  phase: ClusterPhase;
  /** Every place that holds a point, with its count if that shows. */
  places: Array<{ place: ClusterPlace; count: CountPlace | undefined }>;
  /** The numbers beside the places. They are gone while points move. */
  keys: Array<{ place: ClusterPlace; keys: NonNullable<RestPlace["keys"]> }>;
  paint: ClusterPaint;
  /** The size of all numbers of points. */
  keySize: FitTextSize;
};

/** The room of a number in the smallest mark that holds one. */
const NUMBER_ROOM = {
  text: "8",
  width: 2 * POINT_MARK.numberRadius - 2,
  maxLines: 1,
  y: 0,
  bottom: 3,
};

/** The places while points move, where only points at rest keep a line. */
function _getMovingPlaces({
  places,
  rest,
}: Readonly<{
  places: ClusterPlace[];
  rest: readonly RestPlace[];
}>): ClusterScene["places"] {
  return places.map((place) => {
    const { x, y, isCounted, isCrowded, stationaryIndex } = place;
    const atRest = rest.find((other) => {
      return other.place.x === x && other.place.y === y;
    });
    const isShown = isCounted && (stationaryIndex !== undefined || !isCrowded);
    return {
      place,
      count: isShown ? (atRest?.count ?? { x, y }) : undefined,
    };
  });
}

/** What the map shows on a frame under the surrounding theme. */
export function useClusterScene({
  input,
  frame,
  accent,
}: Readonly<{ input: Input; frame: number; accent: string }>): ClusterScene {
  const { travel } = GraphicThemeHooks.useGraphicMotion();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { fontSize: keySize } = useRoomyType({
    step: "3xs",
    rooms: [NUMBER_ROOM],
  });
  const paint = useClusterPaint(accent);
  const phase = getClusterPhase({ frame, easing: travel.easing });
  const places = getClusterPlaces({ input, phase });
  const isResting = phase.name === "apart" || phase.name === "together";
  const getTextSize = (text: string) => {
    const layout = getRoomyLabelLayout({
      ...{ text, role, fontSize: keySize },
      width: MAP_PLOT.width,
    });
    return {
      width: layout ? getPaintedWidthFromLayout(layout) : keySize,
      height: layout ? getLetterReachFromLayout(layout).above : keySize,
    };
  };
  const rest = getRestLayout({
    ...{ input, getTextSize },
    places: isResting
      ? places
      : getClusterPlaces({ input, phase: { name: "apart", grouping: 0 } }),
    isTogether: phase.name === "together",
  });
  return {
    ...{ phase, paint, keySize },
    places: isResting ? rest : _getMovingPlaces({ places, rest }),
    keys: isResting
      ? rest.flatMap(({ place, keys }) => {
          return keys ? [{ place, keys }] : [];
        })
      : [],
  };
}
