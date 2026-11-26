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

function _linkDayRow(
  relations: Map<string, MutableRelation>,
  dayCount: number,
): void {
  const ordered = Array.from({ length: dayCount }, (_unused, index) => {
    return [`days.${index}.number`, `days.${index}.label`];
  }).flat();
  ordered.forEach((slotId, index) => {
    ordered.slice(index + 1).forEach((rightId) => {
      _addHorizontal(relations, slotId, rightId);
    });
    _addVertical(relations, slotId, "caption");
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
  if (unknownIndices.has(desk.index)) {
    _addVertical(relations, "caption", unknownId);
    _addVertical(relations, unknownId, labelId);
  } else {
    _addVertical(relations, "caption", labelId);
  }
  if (!input.showDayImpressions) {
    return;
  }
  const impIds = input.days.map((_day, dayIndex) => {
    return `learners.${desk.index}.impressions.${dayIndex}`;
  });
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
): void {
  _addHorizontal(
    relations,
    `learners.${left.index}.label`,
    `learners.${right.index}.label`,
  );
  if (!input.showDayImpressions) {
    return;
  }
  input.days.forEach((_day, dayIndex) => {
    _addHorizontal(
      relations,
      `learners.${left.index}.impressions.${dayIndex}`,
      `learners.${right.index}.impressions.${dayIndex}`,
    );
  });
}

function _linkStackedDesks(
  relations: Map<string, MutableRelation>,
  upper: ClassroomDeskPosition,
  lower: ClassroomDeskPosition,
  input: Readonly<Input>,
  unknownIndices: ReadonlySet<number>,
): void {
  const lowerTop = unknownIndices.has(lower.index)
    ? `learners.${lower.index}.unknown`
    : `learners.${lower.index}.label`;
  _addVertical(relations, `learners.${upper.index}.label`, lowerTop);
  if (!input.showDayImpressions) {
    return;
  }
  input.days.forEach((_day, dayIndex) => {
    _addVertical(
      relations,
      `learners.${upper.index}.impressions.${dayIndex}`,
      lowerTop,
    );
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
      if (Math.abs(first.y - second.y) < 40) {
        const left = first.x < second.x ? first : second;
        const right = first.x < second.x ? second : first;
        _linkSameRowDesks(relations, left, right, input);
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
      _addVertical(relations, `learners.${desk.index}.label`, labelId);
      if (input.showDayImpressions) {
        input.days.forEach((_day, dayIndex) => {
          _addVertical(
            relations,
            `learners.${desk.index}.impressions.${dayIndex}`,
            labelId,
          );
        });
      }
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
      return [
        `learners.${desk.index}.label`,
        ...(unknownIndices.has(desk.index)
          ? [`learners.${desk.index}.unknown`]
          : []),
        ...(input.showDayImpressions
          ? input.days.map((_day, dayIndex) => {
              return `learners.${desk.index}.impressions.${dayIndex}`;
            })
          : []),
      ];
    }),
    ...CLASSROOM_TOTAL_KEYS.flatMap((key) => {
      return [`labels.${key}`, `totals.${key}`];
    }),
  ];
}

/**
 * Returns symmetric text-to-text clearance relations for every mounted slot in
 * `classroom-day-presence`.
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
  _linkDayRow(relations, input.days.length);
  desks.forEach((desk) => {
    _linkOneDesk(relations, desk, input, unknownIndices);
  });
  _linkDeskPairs(relations, desks, input, unknownIndices);
  _linkTotals(relations, desks, input);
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
