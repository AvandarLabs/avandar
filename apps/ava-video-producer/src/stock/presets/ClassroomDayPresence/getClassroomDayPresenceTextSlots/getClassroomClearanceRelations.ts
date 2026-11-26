import { CLASSROOM_TOTAL_KEYS } from "../ClassroomDayPresenceTextGeometry";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ClassroomDayPresence.schema";
import type { ClassroomDeskPosition } from "../ClassroomDayPresenceTextGeometry";

type ClearanceRelationOptions = {
  input: Readonly<Input>;
  desks: readonly ClassroomDeskPosition[];
  unknownIndices: ReadonlySet<number>;
};

type MutableRelation = {
  above: Set<string>;
  below: Set<string>;
  left: Set<string>;
  right: Set<string>;
};

function _addHorizontal(
  relations: Map<string, MutableRelation>,
  leftId: string,
  rightId: string,
): void {
  relations.get(leftId)?.right.add(rightId);
  relations.get(rightId)?.left.add(leftId);
}

function _addVertical(
  relations: Map<string, MutableRelation>,
  upperId: string,
  lowerId: string,
): void {
  relations.get(upperId)?.below.add(lowerId);
  relations.get(lowerId)?.above.add(upperId);
}

function _getDeskVerticalIds(
  deskIndex: number,
  input: Readonly<Input>,
  unknownIndices: ReadonlySet<number>,
): string[] {
  return [
    ...(unknownIndices.has(deskIndex) ? [`learners.${deskIndex}.unknown`] : []),
    `learners.${deskIndex}.label`,
    ...(input.showDayImpressions
      ? input.days.map((_day, dayIndex) => {
          return `learners.${deskIndex}.impressions.${dayIndex}`;
        })
      : []),
  ];
}

function _linkDayRow(
  relations: Map<string, MutableRelation>,
  input: Readonly<Input>,
  desks: readonly ClassroomDeskPosition[],
  unknownIndices: ReadonlySet<number>,
): void {
  const ordered = Array.from(
    { length: input.days.length },
    (_unused, index) => {
      return [`days.${index}.number`, `days.${index}.label`];
    },
  ).flat();
  ordered.forEach((slotId, index) => {
    ordered.slice(index + 1).forEach((rightId) => {
      _addHorizontal(relations, slotId, rightId);
    });
    _addVertical(relations, slotId, "caption");
    desks.forEach((desk) => {
      _getDeskVerticalIds(desk.index, input, unknownIndices).forEach((id) => {
        _addVertical(relations, slotId, id);
      });
    });
  });
}

function _linkOneDesk(
  relations: Map<string, MutableRelation>,
  desk: ClassroomDeskPosition,
  input: Readonly<Input>,
  unknownIndices: ReadonlySet<number>,
): void {
  const labelId = `learners.${desk.index}.label`;
  const unknownId = `learners.${desk.index}.unknown`;
  const impIds = input.showDayImpressions
    ? input.days.map((_day, dayIndex) => {
        return `learners.${desk.index}.impressions.${dayIndex}`;
      })
    : [];
  _getDeskVerticalIds(desk.index, input, unknownIndices).forEach((id) => {
    _addVertical(relations, "caption", id);
  });
  if (unknownIndices.has(desk.index)) {
    _addVertical(relations, unknownId, labelId);
    impIds.forEach((impId) => {
      _addVertical(relations, unknownId, impId);
    });
  }
  impIds.forEach((impId, dayIndex) => {
    _addVertical(relations, labelId, impId);
    impIds.slice(dayIndex + 1).forEach((rightImpId) => {
      _addHorizontal(relations, impId, rightImpId);
    });
  });
}

function _linkSameRowDesks(
  relations: Map<string, MutableRelation>,
  left: ClassroomDeskPosition,
  right: ClassroomDeskPosition,
  input: Readonly<Input>,
  unknownIndices: ReadonlySet<number>,
): void {
  _addHorizontal(
    relations,
    `learners.${left.index}.label`,
    `learners.${right.index}.label`,
  );
  if (unknownIndices.has(left.index) && unknownIndices.has(right.index)) {
    _addHorizontal(
      relations,
      `learners.${left.index}.unknown`,
      `learners.${right.index}.unknown`,
    );
  }
  if (!input.showDayImpressions) {
    return;
  }
  input.days.forEach((_day, leftDay) => {
    input.days.forEach((_other, rightDay) => {
      _addHorizontal(
        relations,
        `learners.${left.index}.impressions.${leftDay}`,
        `learners.${right.index}.impressions.${rightDay}`,
      );
    });
  });
}

function _linkStackedDesks(
  relations: Map<string, MutableRelation>,
  upper: ClassroomDeskPosition,
  lower: ClassroomDeskPosition,
  input: Readonly<Input>,
  unknownIndices: ReadonlySet<number>,
): void {
  const upperIds = _getDeskVerticalIds(upper.index, input, unknownIndices);
  const lowerIds = _getDeskVerticalIds(lower.index, input, unknownIndices);
  upperIds.forEach((upperId) => {
    lowerIds.forEach((lowerId) => {
      _addVertical(relations, upperId, lowerId);
    });
  });
}

function _linkDeskPairs(
  relations: Map<string, MutableRelation>,
  desks: readonly ClassroomDeskPosition[],
  input: Readonly<Input>,
  unknownIndices: ReadonlySet<number>,
): void {
  desks.forEach((first, firstIndex) => {
    desks.slice(firstIndex + 1).forEach((second) => {
      if (
        Math.abs(first.y - second.y) < 40 ||
        (Math.abs(first.x - second.x) >= 140 &&
          Math.abs(first.y - second.y) < 120)
      ) {
        const left = first.x < second.x ? first : second;
        const right = first.x < second.x ? second : first;
        _linkSameRowDesks(relations, left, right, input, unknownIndices);
        return;
      }
      if (Math.abs(first.x - second.x) < 140) {
        const upper = first.y < second.y ? first : second;
        const lower = first.y < second.y ? second : first;
        _linkStackedDesks(relations, upper, lower, input, unknownIndices);
      }
    });
  });
}

function _linkTotals(
  relations: Map<string, MutableRelation>,
  desks: readonly ClassroomDeskPosition[],
  input: Readonly<Input>,
  unknownIndices: ReadonlySet<number>,
): void {
  CLASSROOM_TOTAL_KEYS.forEach((key, index) => {
    const labelId = `labels.${key}`;
    const totalId = `totals.${key}`;
    _addVertical(relations, labelId, totalId);
    CLASSROOM_TOTAL_KEYS.slice(index + 1).forEach((rightKey) => {
      _addHorizontal(relations, labelId, `labels.${rightKey}`);
      _addHorizontal(relations, totalId, `totals.${rightKey}`);
    });
    const colLeft = 54 + index * 232;
    const colRight = colLeft + 194;
    desks.forEach((desk) => {
      if (desk.x + 65 <= colLeft || desk.x - 65 >= colRight) {
        return;
      }
      _getDeskVerticalIds(desk.index, input, unknownIndices).forEach((id) => {
        _addVertical(relations, id, labelId);
        _addVertical(relations, id, totalId);
      });
    });
  });
}

function _collectMountedSlotIds(
  input: Readonly<Input>,
  desks: readonly ClassroomDeskPosition[],
  unknownIndices: ReadonlySet<number>,
): string[] {
  return [
    ...input.days.flatMap((_day, index) => {
      return [`days.${index}.number`, `days.${index}.label`];
    }),
    "caption",
    ...desks.flatMap((desk) => {
      return _getDeskVerticalIds(desk.index, input, unknownIndices);
    }),
    ...CLASSROOM_TOTAL_KEYS.flatMap((key) => {
      return [`labels.${key}`, `totals.${key}`];
    }),
  ];
}

/**
 * Returns symmetric transitive text-to-text clearance relations for every
 * mounted slot in `classroom-day-presence`.
 */
export function getClassroomClearanceRelations({
  input,
  desks,
  unknownIndices,
}: Readonly<ClearanceRelationOptions>): StockTextNeighbors[] {
  const allIds = _collectMountedSlotIds(input, desks, unknownIndices);
  const relations = new Map<string, MutableRelation>(
    allIds.map((slotId) => {
      return [
        slotId,
        {
          above: new Set(),
          below: new Set(),
          left: new Set(),
          right: new Set(),
        },
      ];
    }),
  );
  _linkDayRow(relations, input, desks, unknownIndices);
  desks.forEach((desk) => {
    _linkOneDesk(relations, desk, input, unknownIndices);
  });
  _linkDeskPairs(relations, desks, input, unknownIndices);
  _linkTotals(relations, desks, input, unknownIndices);
  return allIds.map((slotId) => {
    const entry = relations.get(slotId);
    return {
      slotId,
      ...(entry && entry.above.size ? { above: [...entry.above] } : {}),
      ...(entry && entry.below.size ? { below: [...entry.below] } : {}),
      ...(entry && entry.left.size ? { left: [...entry.left] } : {}),
      ...(entry && entry.right.size ? { right: [...entry.right] } : {}),
    };
  });
}
