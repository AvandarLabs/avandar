import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CoordinationLabel } from "../CoordinationLabel";
import { getCoordinationRequestCardFit } from "../getCoordinationTextFit";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { ReactNode } from "react";

type Props = { place: Input["places"][number]; index: number };
/** Displays the request copy inside its place card. */
export function CoordinationRequestLabel({
  place,
  index,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  return (
    <CoordinationLabel
      text={place.requestLabel}
      x={40}
      y={174 + 108 * index}
      width={280}
      fontSize={12}
      maxLines={3}
      fit={getCoordinationRequestCardFit(theme, index)}
    />
  );
}
