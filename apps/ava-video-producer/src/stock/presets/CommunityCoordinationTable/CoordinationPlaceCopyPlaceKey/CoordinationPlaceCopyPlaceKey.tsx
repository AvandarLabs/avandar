import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CoordinationKey } from "../CoordinationKey";
import { getCoordinationRingFit } from "../getCoordinationTextFit";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { getCoordinationPlaceColorFromIndex } from "../getCoordinationPlaceColorFromIndex";
import type { ReactNode } from "react";

type Props = {
  place: Input["places"][number];
  color: ReturnType<typeof getCoordinationPlaceColorFromIndex>;
  index: number;
};

/** Renders the place's letter in its ring. */
export function CoordinationPlaceCopyPlaceKey({
  place,
  color,
  index,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const rowY = 120 + 108 * index;
  return (
    <CoordinationKey
      text={String.fromCharCode(65 + index)}
      x={25}
      y={rowY}
      dataAttribute="place-key"
      dataValue={place.id}
      fill={color}
      fit={getCoordinationRingFit({
        theme,
        slotId: `places.${index}.key`,
        fieldPath: ["places", index],
        centerX: 25,
        centerY: rowY - 4,
      })}
    />
  );
}
