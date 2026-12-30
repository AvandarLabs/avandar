import { propEq } from "@avandar/utils";
import {
  CARD,
  CARD_ROOMS,
  CELLS,
  COLUMN_GAP,
  STAGE_X,
  SUBGROUP_Y,
  WINDOW_INSET,
  WINDOW_Y,
} from "./drillPlaces.constants";
import type { Input } from "../NestedDrilldownWindow.schema";
import type {
  DrillPlan,
  PlanBox,
  PlanCard,
  PlanColumn,
} from "./drillPlan.types";

type Records = Input["records"];
type Room = { top: number; bottom: number };

const WINDOW: PlanBox = {
  x: STAGE_X.left,
  y: WINDOW_Y.top,
  width: STAGE_X.right - STAGE_X.left,
  height: WINDOW_Y.bottom - WINDOW_Y.top,
};

const INNER_WINDOW: PlanBox = {
  x: WINDOW.x + WINDOW_INSET,
  y: SUBGROUP_Y.top,
  width: WINDOW.width - 2 * WINDOW_INSET,
  height: SUBGROUP_Y.bottom - SUBGROUP_Y.top,
};

/** The groups of some records on one level, as columns side by side. */
function _getColumns({
  records,
  level,
  chosen,
  area,
}: Readonly<{
  records: Records;
  level: 0 | 1;
  chosen: string;
  area: PlanBox;
}>): PlanColumn[] {
  const names = [
    ...new Set(
      records.map(({ groups }) => {
        return groups[level];
      }),
    ),
  ];
  const width = (area.width + COLUMN_GAP) / names.length - COLUMN_GAP;
  return names.map((name, index) => {
    const x = area.x + index * (width + COLUMN_GAP);
    return { name, isChosen: name === chosen, box: { ...area, x, width } };
  });
}

/** The most room a row gets when this many stand under each other. */
function _getMostPitch({
  room: { top, bottom },
  numRows,
  gap,
}: Readonly<{ room: Room; numRows: number; gap: number }>): number {
  return (bottom - top + gap) / numRows;
}

/** The most records that stand in one column. */
function _getNumRows({
  records,
  level,
}: Readonly<{ records: Records; level: 0 | 1 }>): number {
  return Math.max(
    ...records.map(({ groups }) => {
      return records.filter((other) => {
        return other.groups[level] === groups[level];
      }).length;
    }),
  );
}

type GetRowBoxOptions = {
  record: Input["records"][number];
  records: Records;
  level: 0 | 1;
  columns: readonly PlanColumn[];
  room: Room;
  height: number;
};

/** Places a record in the column of its group, under those before it. */
function _getRowBox({
  record,
  records,
  level,
  columns,
  room,
  height,
}: Readonly<GetRowBoxOptions>): PlanBox {
  const name = record.groups[level];
  const { box } = columns.find(propEq("name", name))!;
  const row = records
    .filter(({ groups }) => {
      return groups[level] === name;
    })
    .indexOf(record);
  const numRows = _getNumRows({ records, level });
  const pitch = Math.min(
    _getMostPitch({ room, numRows, gap: CARD.leastGap }),
    height + CARD.mostGap,
  );
  return {
    x: box.x + WINDOW_INSET,
    y: room.top + row * pitch,
    width: box.width - 2 * WINDOW_INSET,
    height,
  };
}

/** Places a record that is left in two columns, row by row. */
function _getCellBox({
  index,
  area,
  room,
  height,
}: Readonly<{
  index: number;
  area: PlanBox;
  room: Room;
  height: number;
}>): PlanBox {
  const { numColumns, numRows, gapX, gapY } = CELLS;
  const inside = area.width - 2 * WINDOW_INSET;
  const width = (inside + gapX) / numColumns - gapX;
  const pitch = Math.min(
    _getMostPitch({ room, numRows, gap: gapY }),
    height + gapX,
  );
  return {
    x: area.x + WINDOW_INSET + (index % numColumns) * (width + gapX),
    y: room.top + Math.floor(index / numColumns) * pitch,
    width,
    height,
  };
}

/** The records of each step, and whether the last ones never move. */
function _getMembers({ records, selectionPath }: Readonly<Input>) {
  const [group, subgroup] = selectionPath;
  const opened = records.filter(({ groups }) => {
    return groups[0] === group;
  });
  const hasChild = subgroup !== undefined;
  const chosen = opened.filter(({ groups }) => {
    return !hasChild || groups[1] === subgroup;
  });
  return {
    opened,
    chosen,
    hasChild,
    /** Nobody leaves the overview. */
    isFixed: chosen.length === records.length,
    /** Nobody leaves the first window. */
    isOpenedFixed: chosen.length === opened.length,
  };
}

type Members = ReturnType<typeof _getMembers>;

/** One height for all cards, so that every step has room for its rows. */
function _getCardHeight({
  records,
  members: { opened, isFixed, isOpenedFixed },
}: Readonly<{ records: Records; members: Members }>): number {
  const { overview, subgroup } = CARD_ROOMS;
  const gap = CARD.leastGap;
  const pitches = [
    ...(isFixed
      ? []
      : [
          _getMostPitch({
            ...{ room: overview, gap },
            numRows: _getNumRows({ records, level: 0 }),
          }),
        ]),
    ...(isOpenedFixed
      ? []
      : [
          _getMostPitch({
            ...{ room: subgroup, gap },
            numRows: _getNumRows({ records: opened, level: 1 }),
          }),
        ]),
  ];
  return Math.min(
    CARD.mostHeight,
    ...pitches.map((pitch) => {
      return pitch - gap;
    }),
  );
}

type Places = {
  records: Records;
  members: Members;
  groups: readonly PlanColumn[];
  subgroups: readonly PlanColumn[];
  height: number;
};

/** Places one record in every step it is still there for. */
function _getCard({
  record,
  index,
  places: { records, members, groups, subgroups, height },
}: Readonly<{
  record: Input["records"][number];
  index: number;
  places: Places;
}>): PlanCard {
  const { opened, chosen, hasChild, isFixed, isOpenedFixed } = members;
  const room = hasChild ? CARD_ROOMS.subgroup : CARD_ROOMS.group;
  const area = hasChild ? INNER_WINDOW : WINDOW;
  const place = chosen.indexOf(record);
  const getCell = (cellHeight: number): PlanBox => {
    // The rows stand as far apart as they need to in the end.
    const last = _getCellBox({
      ...{ index: place, area, room },
      height: height + (hasChild ? CARD.valueHeight : 0),
    });
    return { ...last, height: cellHeight };
  };
  const overview = isFixed
    ? getCell(height)
    : _getRowBox({
        ...{ record, records, height, level: 0, columns: groups },
        room: CARD_ROOMS.overview,
      });
  const getOpened = (): PlanBox => {
    return isOpenedFixed
      ? getCell(height)
      : _getRowBox({
          ...{ record, records: opened, height, level: 1, columns: subgroups },
          room,
        });
  };
  return {
    record,
    index,
    overview,
    opened: opened.includes(record) ? getOpened() : undefined,
    chosen:
      hasChild && place >= 0 ? getCell(height + CARD.valueHeight) : undefined,
  };
}

/**
 * Where everything stands in the overview, in the first window and in the
 * second one.
 *
 * The cards of a step stand under each other, in the order of the input, or
 * already in their last cells. So they can all go sideways at once and then
 * up or down without ever meeting: no two share a row on the way across, and
 * no two of a column change their order.
 */
export function getDrillPlan(input: Readonly<Input>): DrillPlan {
  const { records, selectionPath } = input;
  const members = _getMembers(input);
  const groups = _getColumns({
    ...{ records, level: 0, area: WINDOW },
    chosen: selectionPath[0],
  });
  const subgroups = members.hasChild
    ? _getColumns({
        ...{ records: members.opened, level: 1, area: INNER_WINDOW },
        chosen: selectionPath[1],
      })
    : [];
  const height = _getCardHeight({ records, members });
  const places = { records, members, groups, subgroups, height };
  const cards = records.map((record, index) => {
    return _getCard({ record, index, places });
  });
  return {
    groups,
    subgroups,
    cards,
    window: WINDOW,
    innerWindow: INNER_WINDOW,
    cardHeight: height,
    leastCardWidth: Math.min(
      ...cards.flatMap(({ overview, opened, chosen }) => {
        return [overview, opened, chosen].flatMap((box) => {
          return box ? [box.width] : [];
        });
      }),
    ),
  };
}
