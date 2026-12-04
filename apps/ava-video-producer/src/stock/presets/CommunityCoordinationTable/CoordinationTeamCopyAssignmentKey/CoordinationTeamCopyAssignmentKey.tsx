import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { buildPlaceKeyLetter } from "../buildPlaceKeyLetter";
import { CoordinationKey } from "../CoordinationKey";
import { getCoordinationRingFit } from "../coordinationTextFitHelpers";
import type { getCoordinationPlaceColorFromIndex } from "../getCoordinationPlaceColorFromIndex";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  teamIndex: number;
  placeIndex: number;
  color: ReturnType<typeof getCoordinationPlaceColorFromIndex>;
};

/** Renders the assignment letter in the ring beside the team's name. */
export function CoordinationTeamCopyAssignmentKey({
  slotId,
  teamIndex,
  placeIndex,
  color,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const rowY = 130 + 100 * teamIndex;
  return (
    <CoordinationKey
      text={buildPlaceKeyLetter(placeIndex)}
      x={642}
      y={rowY + 47}
      dataAttribute="assignment-key"
      fill={color}
      fit={getCoordinationRingFit({
        theme,
        slotId,
        fieldPath: ["teams", teamIndex],
        centerX: 642,
        centerY: rowY + 43,
      })}
    />
  );
}
