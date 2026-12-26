import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TRAY } from "./backfillPlaces.constants";
import { isInTray } from "./backfillScene/getReportPlaceFromFrame";
import { getRaisedLabelFromRoom } from "./getRaisedLabelFromRoom";
import { RaisedLabel } from "./RaisedLabel";
import type { LateReport } from "./backfillScene/getLateReportsFromReports";
import type { ReactNode } from "react";

type Props = {
  heading: string;
  late: readonly LateReport[];
  frame: number;
};

/** The heading over the waiting reports. It leaves with the last of them. */
export function ReportTray({
  heading,
  late,
  frame,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const themeSize = GraphicThemeHooks.useGraphicFontSize("3xs");
  const room = { ...TRAY.heading, text: heading, width: TRAY.width };
  const isWaiting = late.some((report) => {
    return isInTray({ report, frame });
  });
  return isWaiting ? (
    <RaisedLabel
      x={TRAY.x}
      room={room}
      label={getRaisedLabelFromRoom({ role, themeSize, room })}
      fit={{ slotId: "copy.newReports", fieldPath: ["copy", "newReports"] }}
    />
  ) : null;
}
