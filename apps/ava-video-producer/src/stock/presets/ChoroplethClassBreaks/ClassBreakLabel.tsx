import {
  getRoomyTypeFromRooms,
  type LabelRoom,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CLASS_BREAK_USUAL_SIZE } from "./classBreakPlaces.constants";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = LabelRoom & {
  x: number;
  kind: "label" | "heading";
  fit: TextFitHint;
  /** The card it stands on, or none when it stands on the stage. */
  card?: "surface";
};

const STEPS = { label: "xs", heading: "xl" } as const;

/** A label as large as the theme asks and its room allows. */
export function ClassBreakLabel({
  x,
  kind,
  fit,
  card,
  ...room
}: Readonly<Props>): ReactNode {
  const type = getRoomyTypeFromRooms({
    role: GraphicThemeHooks.useGraphicTokens().text.graphic.data,
    themeSize: GraphicThemeHooks.useGraphicFontSize(STEPS[kind]),
    usualSize: CLASS_BREAK_USUAL_SIZE[kind],
    rooms: [room],
  });
  return <RoomyLabel {...{ ...room, x, type, fit, card }} />;
}
