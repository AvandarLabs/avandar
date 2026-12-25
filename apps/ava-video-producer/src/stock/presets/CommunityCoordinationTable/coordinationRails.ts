import type { Input } from "./CommunityCoordinationTable.schema";
import type { StagePoint } from "./coordinationPlan/coordinationPlan.types";

/** A rectangle on the stage. */
type StageBox = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
}>;

/** The column a label is set in, from its first baseline to its last ink. */
type LabelColumn = Readonly<{
  x: number;
  y: number;
  width: number;
  maxLines: number;
  bottom: number;
}>;

/** Where the parts of one request stand, left of the table. */
type RequestLayout = Readonly<{
  key: StagePoint;
  name: LabelColumn;
  card: StageBox;
  request: LabelColumn;
  openKey: StagePoint;
  openCaption: LabelColumn;
}>;

/** Where the parts of one team's row stand, right of the table. */
type RowLayout = Readonly<{
  marker: StageBox;
  arrow: string;
  key: StagePoint;
  name: LabelColumn;
  service: LabelColumn;
}>;

/**
 * Lays out a request: its place, its card, and the room for its caption. The
 * card is as high as two lines need. A higher one would push a caption of two
 * lines into the name of the next place.
 */
export function getRequestLayout(index: number): RequestLayout {
  const y = 120 + 108 * index;
  return {
    key: { x: 25, y: y - 4 },
    name: { x: 40, y, width: 280, maxLines: 3, bottom: y + 20 },
    card: { x: 36, y: y + 22, width: 284, height: 36 },
    request: { x: 44, y: y + 37, width: 268, maxLines: 3, bottom: y + 56 },
    openKey: { x: 25, y: y + 69 },
    openCaption: { x: 40, y: y + 73, width: 280, maxLines: 3, bottom: y + 94 },
  };
}

/** Lays out a team's row: its marker, its place, and both of its labels. */
export function getRowLayout(index: number): RowLayout {
  const y = 130 + 100 * index;
  return {
    marker: { x: 634, y: y - 14, width: 16, height: 18 },
    arrow: `M642 ${y + 9} V${y + 23} l-3 -4 m3 4 l3 -4`,
    key: { x: 642, y: y + 43 },
    name: { x: 660, y, width: 260, maxLines: 3, bottom: y + 34 },
    service: { x: 660, y: y + 47, width: 260, maxLines: 3, bottom: y + 82 },
  };
}

/** Lists all labels that share one size, with the column each is set in. */
export function getRailRooms({
  places,
  teams,
  planLabels,
  showUnassignedRequests,
}: Input): ReadonlyArray<LabelColumn & { text: string }> {
  return [
    ...places.flatMap(({ label, requestLabel }, index) => {
      const { name, request, openCaption } = getRequestLayout(index);
      return [
        { text: label, ...name },
        { text: requestLabel, ...request },
        ...(showUnassignedRequests
          ? [{ text: planLabels.unassigned, ...openCaption }]
          : []),
      ];
    }),
    ...teams.flatMap(({ label, serviceLabel }, index) => {
      const { name, service } = getRowLayout(index);
      return [
        { text: label, ...name },
        { text: serviceLabel, ...service },
      ];
    }),
  ];
}
