import { StockLabel } from "../../../primitives/StockLabel";
import {
  COORDINATION_LABEL_SIZE,
  COORDINATION_DETAIL_SIZE,
} from "../CommunityCoordinationTable.constants";
import { getCoordinationLabelFit } from "../coordinationTextFitHelpers";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

/** Keeps community and scenario copy in the reserved lower rails. */
export function CoordinationContextLabels({
  input,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <StockLabel
        text={input.communityLabel}
        x={340}
        y={530}
        width={580}
        fontSize={COORDINATION_LABEL_SIZE}
        maxLines={2}
        fit={getCoordinationLabelFit({
          slotId: "communityLabel",
          fieldPath: ["communityLabel"],
        })}
      />
      <StockLabel
        text={input.scenarioCaption}
        x={40}
        y={579}
        width={880}
        fontSize={COORDINATION_DETAIL_SIZE}
        maxLines={2}
        fit={getCoordinationLabelFit({
          slotId: "scenarioCaption",
          fieldPath: ["scenarioCaption"],
        })}
      />
    </>
  );
}
