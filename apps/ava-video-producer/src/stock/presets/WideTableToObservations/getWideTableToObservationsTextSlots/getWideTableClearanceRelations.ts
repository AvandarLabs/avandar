import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";

const HEADING_IDS = [
  "headings.subject",
  "headings.measure",
  "headings.value",
  "headings.unit",
] as const;

const SOURCE_MEASURE_LABELS = [
  "source.measures.0.label",
  "source.measures.1.label",
] as const;

const SOURCE_MEASURE_UNITS = [
  "source.measures.0.unit",
  "source.measures.1.unit",
] as const;

const SOURCE_SUBJECTS = [
  "source.subjects.0.label",
  "source.subjects.1.label",
] as const;

function _getHeadingRelations(): StockTextNeighbors[] {
  return HEADING_IDS.map((slotId, index) => {
    return {
      slotId,
      above: ["copy.context", "copy.result"],
      below: ["ledger.omitted"],
      left: HEADING_IDS.slice(0, index),
      right: HEADING_IDS.slice(index + 1),
    };
  });
}

function _getSourceRelations(): StockTextNeighbors[] {
  const measureLabelRelations: StockTextNeighbors[] = SOURCE_MEASURE_LABELS.map(
    (slotId, index) => {
      return {
        slotId,
        above: ["copy.context", "copy.source"],
        below: [SOURCE_MEASURE_UNITS[index]],
        left: SOURCE_MEASURE_LABELS.slice(0, index),
        right: SOURCE_MEASURE_LABELS.slice(index + 1),
      };
    },
  );
  const measureUnitRelations: StockTextNeighbors[] = SOURCE_MEASURE_UNITS.map(
    (slotId, index) => {
      return {
        slotId,
        above: ["copy.context", "copy.source", SOURCE_MEASURE_LABELS[index]],
        left: SOURCE_MEASURE_UNITS.slice(0, index),
        right: SOURCE_MEASURE_UNITS.slice(index + 1),
      };
    },
  );
  const subjectRelations: StockTextNeighbors[] = SOURCE_SUBJECTS.map(
    (slotId, index) => {
      return {
        slotId,
        above: [
          "copy.context",
          "copy.source",
          ...SOURCE_SUBJECTS.slice(0, index),
        ],
        below: SOURCE_SUBJECTS.slice(index + 1),
      };
    },
  );
  return [
    ...measureLabelRelations,
    ...measureUnitRelations,
    ...subjectRelations,
  ];
}

/**
 * Returns symmetric transitive horizontal and vertical clearance relations
 * across captions, headings, ledger, and source-guide slots.
 */
export function getWideTableClearanceRelations(): StockTextNeighbors[] {
  return [
    {
      slotId: "copy.context",
      below: [
        "copy.source",
        "copy.result",
        ...HEADING_IDS,
        ...SOURCE_MEASURE_LABELS,
        ...SOURCE_MEASURE_UNITS,
        ...SOURCE_SUBJECTS,
        "ledger.omitted",
      ],
    },
    {
      slotId: "copy.source",
      above: ["copy.context"],
      below: [
        ...SOURCE_MEASURE_LABELS,
        ...SOURCE_MEASURE_UNITS,
        ...SOURCE_SUBJECTS,
      ],
    },
    {
      slotId: "copy.result",
      above: ["copy.context"],
      below: [...HEADING_IDS, "ledger.omitted"],
    },
    ..._getHeadingRelations(),
    {
      slotId: "ledger.omitted",
      above: ["copy.context", "copy.result", ...HEADING_IDS],
    },
    ..._getSourceRelations(),
  ];
}
