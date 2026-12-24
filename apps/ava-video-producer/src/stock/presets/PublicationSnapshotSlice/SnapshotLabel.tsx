import {
  getRoomyTypeFromRooms,
  type LabelRoom,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = LabelRoom & {
  x: number;
  /** The theme's step it is set in, and the size that always has room. */
  size: { step: "3xs" | "xs" | "md" | "xl"; usual: number };
  fieldPath: readonly string[];
  container?: TextFitContainer;
};

/** A heading, as large as the theme asks and its room allows. */
export function SnapshotLabel({
  x,
  size,
  fieldPath,
  container,
  ...room
}: Readonly<Props>): ReactNode {
  const type = getRoomyTypeFromRooms({
    role: GraphicThemeHooks.useGraphicTokens().text.graphic.data,
    themeSize: GraphicThemeHooks.useGraphicFontSize(size.step),
    usualSize: size.usual,
    rooms: [room],
  });
  const fit = { slotId: fieldPath.join("."), fieldPath, container };
  return <RoomyLabel {...{ ...room, x, type, fit }} />;
}
