import { COLD_CHAIN_LEGEND_KEYS } from "../ColdChainCustodyTextGeometry";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ColdChainCustody.schema";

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

function _linkOrderedRow(
  relations: Map<string, MutableRelation>,
  ids: readonly string[],
): void {
  ids.forEach((slotId, index) => {
    ids.slice(index + 1).forEach((rightId) => {
      _addHorizontal(relations, slotId, rightId);
    });
  });
}

function _getColumnIds(column: number, input: Readonly<Input>): string[] {
  if (column === 0 && !input.showMonitoring) {
    return [];
  }
  return COLD_CHAIN_LEGEND_KEYS[column].flatMap((key) => {
    return [...(input.showLedger ? [`totals.${key}`] : []), `copy.${key}`];
  });
}

function _linkHeaderStopsAndCrates(
  relations: Map<string, MutableRelation>,
  input: Readonly<Input>,
): void {
  _addVertical(relations, "sceneLabel", "copy.schematic");
  const stopIds = input.stops.map((_stop, index) => {
    return `stops.${index}.label`;
  });
  const crateIds = input.crates.map((_crate, index) => {
    return `crates.${index}.label`;
  });
  const col0Ids = _getColumnIds(0, input);
  const col0Footers = input.showLedger ? ["copy.total"] : [];
  _linkOrderedRow(relations, stopIds);
  if (stopIds.length > 0) {
    [...crateIds, ...col0Ids, ...col0Footers].forEach((lowerId) => {
      _addVertical(relations, stopIds[0], lowerId);
    });
  }
  [...stopIds, ...crateIds].forEach((lowerId) => {
    _addVertical(relations, "sceneLabel", lowerId);
    _addVertical(relations, "copy.schematic", lowerId);
  });
  crateIds.forEach((upperId, index) => {
    [...crateIds.slice(index + 1), ...col0Ids, ...col0Footers].forEach(
      (lowerId) => {
        _addVertical(relations, upperId, lowerId);
      },
    );
  });
}

function _linkLegendColumn(
  relations: Map<string, MutableRelation>,
  column: number,
  input: Readonly<Input>,
): void {
  if (column === 0 && !input.showMonitoring) {
    return;
  }
  const keys = COLD_CHAIN_LEGEND_KEYS[column];
  keys.forEach((key, row) => {
    if (input.showLedger) {
      _addHorizontal(relations, `totals.${key}`, `copy.${key}`);
    }
    keys.slice(row + 1).forEach((lowerKey) => {
      _addVertical(relations, `copy.${key}`, `copy.${lowerKey}`);
      if (input.showLedger) {
        _addVertical(relations, `totals.${key}`, `copy.${lowerKey}`);
        _addVertical(relations, `copy.${key}`, `totals.${lowerKey}`);
        _addVertical(relations, `totals.${key}`, `totals.${lowerKey}`);
      }
    });
  });
}

function _linkLegendAndFooter(
  relations: Map<string, MutableRelation>,
  input: Readonly<Input>,
): void {
  [0, 1, 2].forEach((column) => {
    _linkLegendColumn(relations, column, input);
  });
  [0, 1, 2].forEach((row) => {
    const rowCopyIds = [0, 1, 2].flatMap((column) => {
      if (column === 0 && !input.showMonitoring) {
        return [];
      }
      const key = COLD_CHAIN_LEGEND_KEYS[column][row];
      return key
        ? [...(input.showLedger ? [`totals.${key}`] : []), `copy.${key}`]
        : [];
    });
    _linkOrderedRow(relations, rowCopyIds);
  });
  if (input.showLedger) {
    _linkOrderedRow(relations, ["copy.total", "totals.total", "copy.arrival"]);
    _getColumnIds(0, input).forEach((id) => {
      _addVertical(relations, id, "copy.total");
      _addVertical(relations, id, "totals.total");
    });
  }
  [..._getColumnIds(1, input), ..._getColumnIds(2, input)].forEach((id) => {
    _addVertical(relations, id, "copy.arrival");
  });
}

function _collectStaticSlotIds(input: Readonly<Input>): string[] {
  return [
    "sceneLabel",
    "copy.schematic",
    ...input.stops.map((_stop, index) => {
      return `stops.${index}.label`;
    }),
    ...input.crates.map((_crate, index) => {
      return `crates.${index}.label`;
    }),
    ...[0, 1, 2].flatMap((column) => {
      return _getColumnIds(column, input);
    }),
    ...(input.showLedger ? ["copy.total", "totals.total"] : []),
    "copy.arrival",
  ];
}

/**
 * Returns symmetric transitive text-to-text clearance relations for every
 * static text slot in `cold-chain-custody`.
 */
export function getColdChainClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const ids = _collectStaticSlotIds(input);
  const relations = new Map<string, MutableRelation>(
    ids.map((slotId) => {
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
  _linkHeaderStopsAndCrates(relations, input);
  _linkLegendAndFooter(relations, input);
  return ids.map((slotId) => {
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
