import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../SpecimenAliquotBalance.schema";

const LEDGER_KEYS = [
  "source",
  "tubes",
  "parentVolume",
  "transferred",
  "remainder",
] as const;

type SpecimenSlotGroups = Readonly<{
  columns: ReadonlyArray<readonly string[]>;
  allTubeIds: readonly string[];
  ledgerValueIds: readonly string[];
  ledgerLabelIds: readonly string[];
  allLedgerIds: readonly string[];
  equationIds: readonly string[];
}>;

function _createSlotGroups(input: Readonly<Input>): SpecimenSlotGroups {
  const prefixes = [
    "parent",
    ...input.aliquots.map((_aliquot, index) => {
      return `aliquots.${index}`;
    }),
  ];
  const columns = prefixes.map((prefix) => {
    return [
      `${prefix}.volume`,
      `${prefix}.label`,
      ...(input.showLineage ? [`${prefix}.id`] : []),
    ];
  });
  const ledgerValueIds = LEDGER_KEYS.map((key) => {
    return `ledger.${key}`;
  });
  const ledgerLabelIds = LEDGER_KEYS.map((key) => {
    return `copy.${key}`;
  });
  return {
    columns,
    allTubeIds: columns.flat(),
    ledgerValueIds,
    ledgerLabelIds,
    allLedgerIds: [...ledgerValueIds, ...ledgerLabelIds],
    equationIds: input.showEquation ? ["equation"] : [],
  };
}

function _getColumnRelations(groups: SpecimenSlotGroups): StockTextNeighbors[] {
  return groups.columns.flatMap((column, columnIndex) => {
    const leftColumns = groups.columns.slice(0, columnIndex).flat();
    const rightColumns = [
      ...groups.columns.slice(columnIndex + 1).flat(),
      ...groups.allLedgerIds,
    ];
    return column.map((slotId, rowIndex) => {
      return {
        slotId,
        above: ["sceneLabel", "unitLabel", ...column.slice(0, rowIndex)],
        below: [...column.slice(rowIndex + 1), ...groups.equationIds],
        left: leftColumns,
        right: rightColumns,
      };
    });
  });
}

function _getLedgerRelations(groups: SpecimenSlotGroups): StockTextNeighbors[] {
  const leftOfLedger = [
    "unitLabel",
    ...groups.allTubeIds,
    ...groups.equationIds,
  ];
  const valueRelations = groups.ledgerValueIds.map((slotId, index) => {
    return {
      slotId,
      above: ["sceneLabel", ...groups.ledgerValueIds.slice(0, index)],
      below: groups.ledgerValueIds.slice(index + 1),
      left: leftOfLedger,
      right: groups.ledgerLabelIds,
    };
  });
  const labelRelations = groups.ledgerLabelIds.map((slotId, index) => {
    return {
      slotId,
      above: ["sceneLabel", ...groups.ledgerLabelIds.slice(0, index)],
      below: groups.ledgerLabelIds.slice(index + 1),
      left: [...leftOfLedger, ...groups.ledgerValueIds],
    };
  });
  return [...valueRelations, ...labelRelations];
}

/**
 * Builds symmetric transitive text-to-text clearance relations across every
 * coexisting `specimen-aliquot-balance` caption, tube, ledger, and equation
 * slot.
 */
export function getSpecimenClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const groups = _createSlotGroups(input);
  return [
    {
      slotId: "sceneLabel",
      below: [
        "unitLabel",
        ...groups.allTubeIds,
        ...groups.allLedgerIds,
        ...groups.equationIds,
      ],
    },
    {
      slotId: "unitLabel",
      above: ["sceneLabel"],
      below: [...groups.allTubeIds, ...groups.equationIds],
      right: groups.allLedgerIds,
    },
    ..._getColumnRelations(groups),
    ..._getLedgerRelations(groups),
    ...(input.showEquation
      ? [
          {
            slotId: "equation",
            above: ["sceneLabel", "unitLabel", ...groups.allTubeIds],
            right: groups.allLedgerIds,
          },
        ]
      : []),
  ];
}
