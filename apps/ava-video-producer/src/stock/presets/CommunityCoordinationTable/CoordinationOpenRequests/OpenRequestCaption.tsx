import { StockLabel } from "../../../primitives/StockLabel";
import { COORDINATION_DETAIL_SIZE } from "../CommunityCoordinationTable.constants";
import { getCoordinationLabelFit } from "../coordinationTextFitHelpers";
import { OpenPlaceKey } from "./OpenPlaceKey";
import type { ReactNode } from "react";

type Props = {
  placeId: string;
  index: number;
  x: number;
  accent: string;
  text: string;
};
/** One open place's lettered key beside the unassigned caption. */
export function OpenRequestCaption({
  placeId,
  index,
  x,
  accent,
  text,
}: Readonly<Props>): ReactNode {
  return (
    <g data-unassigned-caption={placeId}>
      <OpenPlaceKey index={index} x={x} accent={accent} />
      <StockLabel
        text={text}
        x={x + 20}
        y={86}
        width={405}
        fontSize={COORDINATION_DETAIL_SIZE}
        maxLines={2}
        fit={getCoordinationLabelFit({
          slotId: `openRequests.${index}.label`,
          fieldPath: ["planLabels", "unassigned"],
        })}
      />
    </g>
  );
}
