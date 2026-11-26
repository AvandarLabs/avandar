import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../SchoolTransitionRehearsal.schema";

type RelationEdge = Readonly<{
  first: string;
  second: string;
  axis: "vertical" | "horizontal";
}>;

const STATIC_IDS = [
  "labels.example",
  "labels.setting",
  "labels.practice",
  "labels.choice",
  "stops.0.label",
  "stops.1.label",
  "people.learner",
  "people.companion",
] as const;

const VERTICAL_CHAINS: ReadonlyArray<readonly string[]> = [
  [
    "labels.example",
    "labels.setting",
    "labels.choice",
    "stops.0.label",
    "people.learner",
  ],
  [
    "labels.example",
    "labels.setting",
    "labels.choice",
    "stops.0.label",
    "people.companion",
  ],
  [
    "labels.example",
    "labels.practice",
    "labels.choice",
    "stops.0.label",
    "people.companion",
  ],
  [
    "labels.example",
    "labels.practice",
    "labels.choice",
    "stops.1.label",
    "people.companion",
  ],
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

/**
 * Declares symmetric transitive directional clearance relations between
 * header, stop, people, and optional practice-strip action slots.
 */
export function getRehearsalClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const slotIds: string[] = [
    ...STATIC_IDS,
    ...(input.showPracticeStrip
      ? ["stops.0.actionLabel", "stops.1.actionLabel"]
      : []),
  ];
  const edges: RelationEdge[] = [
    ...VERTICAL_CHAINS.flatMap((chain) => {
      return _createChainEdges(chain, "vertical");
    }),
    ..._createChainEdges(["labels.setting", "labels.practice"], "horizontal"),
    ..._createChainEdges(["stops.0.label", "stops.1.label"], "horizontal"),
    ..._createChainEdges(["people.learner", "people.companion"], "horizontal"),
    ...(input.showPracticeStrip
      ? _createChainEdges(
          ["stops.0.actionLabel", "stops.1.actionLabel"],
          "horizontal",
        )
      : []),
  ];
  return _createSymmetricNeighbors(slotIds, edges);
}
