import { propEq } from "@avandar/utils";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { TITLE } from "./backfillPlaces.constants";
import { useBackfillScene } from "./backfillScene/useBackfillScene";
import { DayChart } from "./DayChart/DayChart";
import { ReportChips } from "./ReportChips";
import { ReportRoster } from "./ReportRoster";
import { ReportTray } from "./ReportTray";
import { SnapshotCards } from "./SnapshotCards/SnapshotCards";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SurveillanceReportingBackfill.schema";
import type { ReactNode } from "react";

/** Explicit authored scene props. */
export type Props = GraphicProps & { input: Input };

/**
 * Late reports change past days. Each one leaves the tray of the revised
 * snapshot for the day it happened on, and only that day's column and number
 * grow, on the frame it lands. The new total is told when all of them are in.
 */
export function SurveillanceReportingBackfill({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { copy, records, eventBins } = input;
  const scene = useBackfillScene(input);
  const title = { ...TITLE, text: copy.context };
  const titleType = useRoomyType({ step: "md", rooms: [title] });
  return (
    <g
      data-earlier-total={records.filter(propEq("firstSnapshot", 0)).length}
      data-revised-total={records.length}
    >
      <RoomyLabel
        {...title}
        type={titleType}
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
      <SnapshotCards {...{ input, frame, accent }} />
      <ReportTray heading={copy.newReports} late={scene.late} frame={frame} />
      <DayChart {...{ input, scene, frame, accent }} />
      <ReportRoster {...{ records, frame, accent }} late={scene.late} />
      <ReportChips {...{ eventBins, scene, frame, accent }} />
    </g>
  );
}
