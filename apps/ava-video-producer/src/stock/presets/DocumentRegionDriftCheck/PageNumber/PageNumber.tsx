import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SAVED_PAGE_BOUNDS } from "../DocumentPageGeometry.constants";
import { pageMessage } from "../DocumentRegionDriftCheck.controls";
import { getRegionFromInput } from "../getRegionFromInput";
import { SetupFadeIn } from "../SetupFadeIn";
import { getPageNumberPlace } from "./getPageNumberPlace";
import type { Input } from "../DocumentRegionDriftCheck.schema";
import type { ReactNode } from "react";

/** The widest and tallest the words may be. */
const ROOM = { width: 140, maxLines: 1, y: 12, bottom: 17 };

/** Which page of the saved document the region is on. */
export function PageNumber({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): ReactNode {
  const { sketch, text: roles } = GraphicThemeHooks.useGraphicTokens();
  const room = { ...ROOM, text: `${pageMessage.message}: ${input.saved.page}` };
  const { fontSize } = useRoomyType({ step: "3xs", rooms: [room] });
  const role = roles.graphic.data;
  const layout = getRoomyLabelLayout({ ...room, role, fontSize });
  const place = getPageNumberPlace({
    region: getRegionFromInput(input),
    width: layout ? getPaintedWidthFromLayout(layout) : room.width,
    fontSize,
  });
  const y = SAVED_PAGE_BOUNDS.y + place.y;
  return (
    <SetupFadeIn frame={frame}>
      <RoomyLabel
        {...room}
        x={SAVED_PAGE_BOUNDS.x + place.x}
        y={y}
        bottom={y + fontSize}
        type={{ fontSize, drop: 0 }}
        card="surface"
        fit={{
          slotId: "saved.page",
          fieldPath: ["saved", "page"],
          bounds: SAVED_PAGE_BOUNDS,
          unsupportedGeometry:
            sketch.box.roughness > 0 ? "rough-box" : undefined,
        }}
      />
    </SetupFadeIn>
  );
}
