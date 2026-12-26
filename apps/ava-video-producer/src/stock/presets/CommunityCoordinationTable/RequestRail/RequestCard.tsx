import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRequestLayout } from "../coordinationRailHelpers";
import type { RoomyType } from "../../../primitives/RoomyLabel/roomyLabelHelpers";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { CoordinationLook } from "../coordinationLook/useCoordinationLook";
import type { ReactNode } from "react";

type Props = {
  place: Input["places"][number];
  index: number;
  look: CoordinationLook;
  type: RoomyType;
};

/** The outlined card with what a place asks for. */
export function RequestCard({
  place,
  index,
  look,
  type,
}: Readonly<Props>): ReactNode {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { card, request } = getRequestLayout(index);
  const { x: left, y: top, width, height } = card;
  const radius = scales.corner(corner.chip);
  const stroke = look.lines.thin / 2;
  return (
    <>
      <SteadyRect
        data-request-card={place.id}
        {...card}
        rx={radius}
        fill="none"
        stroke={look.neutral}
        strokeWidth={look.lines.thin}
      />
      <RoomyLabel
        text={place.requestLabel}
        fit={{
          slotId: `places.${index}.requestLabel`,
          fieldPath: ["places", index, "requestLabel"],
          container: { left, top, width, height, radius, stroke },
        }}
        {...{ ...request, type }}
      />
    </>
  );
}
