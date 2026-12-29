import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { MAP_PLOT, POINT_LIST } from "./MapClusterUnfold.constants";
import type { Input } from "./MapClusterUnfold.schema";
import type { ClusterPhase } from "./useClusterScene/getClusterPhase";
import type { ReactNode } from "react";

type Props = { input: Input; phaseName: ClusterPhase["name"] };

/** The rooms of the title, of each half, and of what the map shows. */
const ROOMS = {
  title: { x: MAP_PLOT.x, width: 864, maxLines: 1, y: 28, bottom: 44 },
  before: { x: MAP_PLOT.x, width: 440, maxLines: 3, y: 58, bottom: 101 },
  after: {
    x: POINT_LIST.x,
    width: POINT_LIST.width,
    maxLines: 3,
    y: 58,
    bottom: 101,
  },
  state: {
    x: MAP_PLOT.x,
    width: MAP_PLOT.width,
    maxLines: 2,
    y: 116,
    bottom: 137,
  },
};

/** What the map shows in each phase, by the field that says it. */
const STATES = {
  apart: "points",
  joining: "points",
  together: "clusters",
  leaving: "unfolding",
} as const;

/** The title, a heading over each half, and what the map shows just now. */
export function ClusterHeadings({
  input: { copy, labels },
  phaseName,
}: Readonly<Props>): ReactNode {
  const states = {
    points: labels.points,
    clusters: labels.clusters,
    unfolding: "Unfolding",
  };
  const state = STATES[phaseName];
  const headings = [
    { ...ROOMS.title, text: copy.context, field: ["copy", "context"] },
    { ...ROOMS.before, text: copy.before, field: ["copy", "before"] },
    { ...ROOMS.after, text: copy.after, field: ["copy", "after"] },
    {
      ...ROOMS.state,
      text: states[state],
      field: state === "unfolding" ? ["labels"] : ["labels", state],
    },
  ];
  // One size for every state, so that only the words change.
  const stateRooms = Object.values(states).map((text) => {
    return { ...ROOMS.state, text };
  });
  const type = useRoomyType({
    step: "xs",
    rooms: [...headings, ...stateRooms],
  });
  return headings.map(({ field, ...heading }) => {
    const slotId = field.length > 1 ? field.join(".") : "labels.unfolding";
    return (
      <RoomyLabel
        key={heading.y + heading.x}
        {...{ ...heading, type }}
        fit={{ slotId, fieldPath: field }}
      />
    );
  });
}
