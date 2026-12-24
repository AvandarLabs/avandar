import { getLetterReachFromLayout } from "../../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import {
  getRoomyLabelLayout,
  getRoomySizes,
} from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AREA_MAP, TAG_ROOM } from "../areaPlaces.constants";
import { getAreaSitePlaces } from "./getAreaSitePlaces";
import { useAreaPaint } from "./useAreaPaint";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../ProportionalSymbolArea.schema";
import type { AreaSitePlace } from "./getAreaSitePlaces";
import type { AreaPaint } from "./useAreaPaint";

/** One site as it is drawn. */
export type AreaSitePlan = AreaSitePlace & {
  site: Input["sites"][number];
  index: number;
  /** Whether its disc has room for its value. */
  isValueInside: boolean;
};

/** Places, sizes and colors of a whole graphic. They hold on every frame. */
export type AreaPlan = {
  sites: AreaSitePlan[];
  paint: AreaPaint;
  /** The size of numbers beside circles, and of values in them. */
  tagSize: FitTextSize;
  valueSize: FitTextSize;
};

type TextSize = { width: number; height: number };

/** Between a value and the outline of its disc, and more in a rough one. */
const VALUE_MARGIN = 2;
const ROUGH_MARGIN = 5;
/** The widest number a site may have. */
const WIDEST_TAG = "#4";
/** The room that sets the size of the numbers beside circles. */
const TAG_TYPE_ROOM = {
  text: WIDEST_TAG,
  width: TAG_ROOM.width,
  maxLines: 1,
  y: 0,
  bottom: 3,
};

function _getTextSize({
  text,
  fontSize,
  role,
}: Readonly<{
  text: string;
  fontSize: FitTextSize;
  role: ResolvedTypeStyle;
}>): TextSize {
  const layout = getRoomyLabelLayout({
    text,
    width: AREA_MAP.size,
    role,
    fontSize,
  });
  return layout
    ? {
        width: getPaintedWidthFromLayout(layout),
        height: getLetterReachFromLayout(layout).above,
      }
    : { width: fontSize, height: fontSize };
}

/** The largest size at which a value fits its disc, or undefined for none. */
function _getSizeInDisc({
  value,
  radius,
  sizes,
  role,
}: Readonly<{
  value: number;
  radius: number;
  sizes: readonly FitTextSize[];
  role: ResolvedTypeStyle;
}>): FitTextSize | undefined {
  return sizes.find((fontSize) => {
    const { width, height } = _getTextSize({
      text: String(value),
      fontSize,
      role,
    });
    return Math.hypot(width, height) / 2 <= radius;
  });
}

/** Places, sizes and colors for one input under the surrounding theme. */
export function useAreaPlan({
  input,
  accent,
}: Readonly<{ input: Input; accent: string }>): AreaPlan {
  const { sketch, text } = GraphicThemeHooks.useGraphicTokens();
  const role = text.graphic.data;
  const sizes = getRoomySizes(GraphicThemeHooks.useGraphicFontSize("2xl"));
  const paint = useAreaPaint(accent);
  const { fontSize: tagSize } = useRoomyType({
    step: "xs",
    rooms: [TAG_TYPE_ROOM],
  });
  const margin = sketch.shape.roughness > 0 ? ROUGH_MARGIN : VALUE_MARGIN;
  const valueSizes = input.sites.map(({ value }) => {
    const radius = Math.sqrt((value * input.areaPerUnit) / Math.PI);
    const room = radius - paint.outlineWidth / 2 - margin;
    return _getSizeInDisc({ value, radius: room, sizes, role });
  });
  const isInside = valueSizes.map((size) => {
    return size !== undefined;
  });
  const places = getAreaSitePlaces({
    input,
    needsCallout: isInside.map((fits) => {
      return !fits;
    }),
    tagSize: _getTextSize({ text: WIDEST_TAG, fontSize: tagSize, role }),
  });
  const sizesInDiscs = valueSizes.filter((size) => {
    return size !== undefined;
  });
  return {
    paint,
    tagSize,
    // One size for every value, so that only the discs differ.
    valueSize: sizesInDiscs.reduce((least, size) => {
      return size < least ? size : least;
    }, sizes[0]),
    sites: input.sites.map((site, index) => {
      return { ...places[index], site, index, isValueInside: isInside[index] };
    }),
  };
}
