import {
  getRoomyTypeFromRooms,
  type LabelRoom,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PUSHDOWN_USUAL_SIZE } from "./pushdownPlaces.constants";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = LabelRoom & {
  x: number;
  step: "xs" | "md" | "xl";
  /** The largest size it may have beside others. */
  most?: number;
  fit: TextFitHint;
  card?: "copy";
};

/** A label as large as the theme asks and its room allows. */
export function PushdownLabel({
  x,
  step,
  most = Infinity,
  fit,
  card,
  ...room
}: Readonly<Props>): ReactNode {
  const type = getRoomyTypeFromRooms({
    role: GraphicThemeHooks.useGraphicTokens().text.graphic.data,
    themeSize: Math.min(most, GraphicThemeHooks.useGraphicFontSize(step)),
    usualSize: PUSHDOWN_USUAL_SIZE,
    rooms: [room],
  });
  return <RoomyLabel {...{ ...room, x, type, fit, card }} />;
}
