import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ResidentBudgetBallots.schema";

type RelationEdge = Readonly<{
  first: string;
  second: string;
  axis: "vertical" | "horizontal";
}>;

const HEADER_RANGES: ReadonlyArray<
  Readonly<{ slotId: string; xMin: number; xMax: number }>
> = [
  { slotId: "labels.choices", xMin: 48, xMax: 318 },
  { slotId: "labels.box", xMin: 350, xMax: 610 },
  { slotId: "labels.tally", xMin: 650, xMax: 912 },
];

function _createChainEdges(
  orderedIds: readonly string[],
  axis: "vertical" | "horizontal",
): RelationEdge[] {
  return orderedIds.flatMap((first, firstIndex) => {
    return orderedIds.slice(firstIndex + 1).map((second) => {
      return { first, second, axis };
    });
  });
}

function _getColumnVerticalEdges(input: Readonly<Input>): RelationEdge[] {
  const columnCount = input.projects.length + 1;
  const columnWidth = 864 / columnCount;
  return Array.from({ length: columnCount }, (_unused, columnIndex) => {
    const columnMin = 48 + columnIndex * columnWidth;
    const columnMax = columnMin + columnWidth - 16;
    const labelId =
      columnIndex < input.projects.length
        ? `projects.${columnIndex}.label`
        : "labels.abstained";
    const totalId =
      columnIndex < input.projects.length
        ? `projects.${columnIndex}.total`
        : "abstained.total";
    const columnNodes = [
      ...(input.showTotals ? [totalId] : []),
      labelId,
      "labels.unit",
      "closingNote",
    ];
    const matchingHeaders = HEADER_RANGES.filter((header) => {
      return header.xMin < columnMax && header.xMax > columnMin;
    });
    return matchingHeaders.flatMap((header) => {
      return _createChainEdges(
        ["labels.example", header.slotId, ...columnNodes],
        "vertical",
      );
    });
  }).flat();
}

function _createSymmetricNeighbors(
  slotIds: readonly string[],
  edges: readonly RelationEdge[],
): StockTextNeighbors[] {
  return slotIds.map((slotId) => {
    const above = new Set<string>();
    const below = new Set<string>();
    const left = new Set<string>();
    const right = new Set<string>();
    edges.forEach((edge) => {
      if (edge.axis === "vertical") {
        if (edge.first === slotId) {
          below.add(edge.second);
        }
        if (edge.second === slotId) {
          above.add(edge.first);
        }
        return;
      }
      if (edge.first === slotId) {
        right.add(edge.second);
      }
      if (edge.second === slotId) {
        left.add(edge.first);
      }
    });
    return {
      slotId,
      above: [...above],
      below: [...below],
      left: [...left],
      right: [...right],
    };
  });
}

/** Returns symmetric transitive clearance relations for ballot slots. */
export function getBallotClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const labelIds = [
    ...input.projects.map((_project, index) => {
      return `projects.${index}.label`;
    }),
    "labels.abstained",
  ];
  const totalIds = input.showTotals
    ? [
        ...input.projects.map((_project, index) => {
          return `projects.${index}.total`;
        }),
        "abstained.total",
      ]
    : [];
  const allIds = [
    "labels.example",
    "labels.choices",
    "labels.box",
    "labels.tally",
    "labels.unit",
    "closingNote",
    ...labelIds,
    ...totalIds,
  ];
  const edges: RelationEdge[] = [
    ..._createChainEdges(
      ["labels.choices", "labels.box", "labels.tally"],
      "horizontal",
    ),
    ..._createChainEdges(labelIds, "horizontal"),
    ..._createChainEdges(totalIds, "horizontal"),
    ..._getColumnVerticalEdges(input),
  ];
  return _createSymmetricNeighbors(allIds, edges);
}
