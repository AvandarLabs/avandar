import { StockLabel } from "../../../primitives/StockLabel";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { COORDINATION_DETAIL_SIZE } from "../CommunityCoordinationTable.constants";
import { getCoordinationRequestCardFit } from "../coordinationTextFitHelpers";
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
    <StockLabel
      text={place.requestLabel}
      x={40}
      y={174 + 108 * index}
      width={280}
      fontSize={COORDINATION_DETAIL_SIZE}
      maxLines={3}
      fit={getCoordinationRequestCardFit({ theme, index })}
    />
  );
}
