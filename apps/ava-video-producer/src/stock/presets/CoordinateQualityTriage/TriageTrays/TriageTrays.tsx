import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { TRAY } from "../triagePlaces.constants";
import { ReasonTray } from "./ReasonTray";
import type { Input } from "../CoordinateQualityTriage.schema";
import type { CoordinateTriage } from "../makeCoordinateTriageFromInputAndFrame";
import type { ReactNode } from "react";

type Props = { triage: CoordinateTriage; labels: Input["labels"] };

/** From the lowest words to the end of the stage. */
const MARGIN = 4;

/** One tray for each reason, in the order in which the rows need them. */
export function TriageTrays({
  triage: { trays, tallies, rows },
  labels,
}: Readonly<Props>): ReactNode {
  const words = trays.map((reason) => {
    return {
      text: labels[reason],
      width: TRAY.wordsWidth,
      maxLines: 6,
      y: TRAY.wordsY,
      bottom: STOCK_TEXT_CANVAS.height - MARGIN,
    };
  });
  const type = useRoomyType({ step: "3xs", rooms: words });
  return (
    <g>
      {trays.map((reason, place) => {
        return (
          <ReasonTray
            key={reason}
            {...{ reason, place, type }}
            words={words[place]}
            numOutcomeRows={tallies[reason]}
            numRows={rows.length}
          />
        );
      })}
    </g>
  );
}
