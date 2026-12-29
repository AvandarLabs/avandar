import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DAY_NAME_GAP, DAY_NAMES } from "../backfillPlaces.constants";
import { getDayColumns } from "../backfillScene/dayColumnHelpers";
import { getLabelLayout } from "../getLabelLayout";
import { AxisTitle } from "./AxisTitle";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { LabelRoom } from "../../../primitives/RoomyLabel/roomyLabelHelpers";
import type { Input } from "../SurveillanceReportingBackfill.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "eventBins"> & {
  /** What the days are. */
  title: string;
};

type Name = LabelRoom & {
  x: number;
  fontSize: FitTextSize;
  anchor: "middle";
};

/** The lowest that the letters of a name reach. */
function _getNameBottom({
  name,
  role,
}: Readonly<{ name: Name; role: ResolvedTypeStyle }>): number {
  const layout = getLabelLayout({ ...name, role });
  const depth = layout
    ? getLastBaselineRise(layout) + getLastLineDepthFromLayout(layout)
    : 0;
  return name.y + depth;
}

/** The name of each day under its column, and what the days are under them. */
export function DayNames({ eventBins, title }: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const columns = getDayColumns(eventBins.length);
  const rooms = eventBins.map(({ label }, index) => {
    const width = columns[index].pitch - DAY_NAME_GAP;
    return { ...DAY_NAMES, text: label, width };
  });
  const { fontSize, drop } = useRoomyType({ step: "3xs", rooms });
  const names = rooms.map((room, index): Name => {
    const { middle: x } = columns[index];
    return { ...room, x, y: room.y + drop, fontSize, anchor: "middle" };
  });
  const bottoms = names.map((name) => {
    return _getNameBottom({ name, role });
  });
  return (
    <g>
      {names.map((name, index) => {
        return (
          <LabelInRoom
            key={eventBins[index].id}
            {...name}
            fit={{
              slotId: `eventBins.${index}.label`,
              fieldPath: ["eventBins", index, "label"],
            }}
          />
        );
      })}
      <AxisTitle text={title} top={Math.max(...bottoms)} />
    </g>
  );
}
