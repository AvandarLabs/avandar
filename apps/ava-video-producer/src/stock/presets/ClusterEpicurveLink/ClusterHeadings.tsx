import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { CHART, MAP } from "./clusterPlaces.constants";
import { GrowingLabel } from "./GrowingLabel";
import type { Input } from "./ClusterEpicurveLink.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "copy">;

/** One line. Letters that a theme sets far apart move closer to stay on it. */
const TITLE = { width: 900, maxLines: 2, y: 34, bottom: 47 };
const VIEW = { maxLines: 4, y: 57, bottom: 108 };
/** The heading of the map may reach almost to that of the chart. */
const MAP_HEADING_WIDTH = 274;
/** The baseline of a heading on one line, right over its view. */
const VIEW_BASELINE = 104;

/** The title, and what the map and the chart show. */
export function ClusterHeadings({
  copy: { context, map, curve },
}: Readonly<Props>): ReactNode {
  const title = { ...TITLE, text: context };
  const views = [
    { id: "map", text: map, x: MAP.x, width: MAP_HEADING_WIDTH, ...VIEW },
    { id: "curve", text: curve, x: CHART.x, width: CHART.width, ...VIEW },
  ];
  const titleType = useRoomyType({ step: "xl", rooms: [title] });
  const type = useRoomyType({ step: "3xs", rooms: views });
  return (
    <g>
      <RoomyLabel
        {...title}
        x={MAP.x}
        type={titleType}
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
      {views.map(({ id, ...view }) => {
        return (
          <GrowingLabel
            key={id}
            {...{ ...view, type }}
            restY={VIEW_BASELINE}
            grows="up"
            fit={{ slotId: `copy.${id}`, fieldPath: ["copy", id] }}
          />
        );
      })}
    </g>
  );
}
