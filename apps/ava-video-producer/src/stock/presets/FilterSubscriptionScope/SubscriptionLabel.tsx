import {
  getRoomyTypeFromRooms,
  type LabelRoom,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = LabelRoom & {
  x: number;
  /** The theme's step it is set in, and the size that always has room. */
  size: { step: "xs" | "md" | "xl"; usual: number };
  /** Every label it shares its size with, itself if none are given. */
  rooms?: readonly LabelRoom[];
  fit: TextFitHint;
  /** Whether it stands on a view and not on the stage. */
  isOnView?: boolean;
};

/** A label as large as the theme asks and its room allows. */
export function SubscriptionLabel({
  x,
  size,
  rooms,
  fit,
  isOnView = false,
  ...room
}: Readonly<Props>): ReactNode {
  const type = getRoomyTypeFromRooms({
    role: GraphicThemeHooks.useGraphicTokens().text.graphic.data,
    themeSize: GraphicThemeHooks.useGraphicFontSize(size.step),
    usualSize: size.usual,
    rooms: rooms ?? [room],
  });
  const card = isOnView ? "surface" : undefined;
  return <RoomyLabel {...{ ...room, x, type, fit, card }} />;
}
