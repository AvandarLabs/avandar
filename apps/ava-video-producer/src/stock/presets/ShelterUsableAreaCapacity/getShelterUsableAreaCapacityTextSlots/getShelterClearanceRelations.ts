import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";

type RelationEdge = Readonly<{
  first: string;
  second: string;
  axis: "vertical" | "horizontal";
}>;

const ROLES = ["sleeping", "circulation", "storage", "closed"] as const;

const ALL_STATIC_IDS: readonly string[] = [
  "copy.context",
  "copy.gross",
  "values.gross",
  ...ROLES.flatMap((role) => {
    return [
      `roleLegend.${role}.index`,
      `copy.${role}`,
      `roleLegend.${role}.area`,
    ];
  }),
  "copy.usable",
  "values.usable",
  "copy.benchmark",
  "illustrativeAreaPerPlace",
  "copy.areaUnit",
  "copy.capacity",
  "values.equivalents",
  "copy.demand",
  "registeredPeople",
  "copy.shortfall",
  "values.shortfall",
  "copy.spare",
  "values.spare",
];

const VERTICAL_CHAINS: ReadonlyArray<readonly string[]> = [
  [
    "copy.context",
    "copy.gross",
    "copy.usable",
    "copy.benchmark",
    "illustrativeAreaPerPlace",
    "copy.areaUnit",
  ],
  [
    "copy.context",
    "values.gross",
    "values.usable",
    "copy.benchmark",
    "illustrativeAreaPerPlace",
    "copy.areaUnit",
  ],
  [
    "copy.context",
    ...ROLES.map((role) => {
      return `roleLegend.${role}.index`;
    }),
    "copy.capacity",
    "values.equivalents",
    "copy.shortfall",
    "values.shortfall",
  ],
  [
    "copy.context",
    ...ROLES.map((role) => {
      return `copy.${role}`;
    }),
    "copy.capacity",
    "values.equivalents",
    "copy.shortfall",
    "values.shortfall",
  ],
  [
    "copy.context",
    ...ROLES.map((role) => {
      return `copy.${role}`;
    }),
    "copy.demand",
    "registeredPeople",
    "copy.spare",
    "values.spare",
  ],
  [
    "copy.context",
    ...ROLES.map((role) => {
      return `roleLegend.${role}.area`;
    }),
    "copy.demand",
    "registeredPeople",
    "copy.spare",
    "values.spare",
  ],
];

const HORIZONTAL_CHAINS: ReadonlyArray<readonly string[]> = [
  [
    "copy.gross",
    "values.gross",
    "roleLegend.sleeping.index",
    "copy.sleeping",
    "roleLegend.sleeping.area",
  ],
  ...ROLES.slice(1).map((role) => {
    return [
      `roleLegend.${role}.index`,
      `copy.${role}`,
      `roleLegend.${role}.area`,
    ];
  }),
  ["copy.usable", "values.usable", "copy.capacity", "copy.demand"],
  ["copy.benchmark", "values.equivalents", "registeredPeople"],
  ["copy.benchmark", "copy.shortfall", "copy.spare"],
  ["illustrativeAreaPerPlace", "copy.shortfall", "copy.spare"],
  ["illustrativeAreaPerPlace", "values.shortfall", "values.spare"],
  ["copy.areaUnit", "values.shortfall", "values.spare"],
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
 * Declares symmetric transitive directional clearance relations across
 * context, gross, role legend, usable measures, and capacity summary slots.
 */
export function getShelterClearanceRelations(): StockTextNeighbors[] {
  const edges: RelationEdge[] = [
    ...VERTICAL_CHAINS.flatMap((chain) => {
      return _createChainEdges(chain, "vertical");
    }),
    ...HORIZONTAL_CHAINS.flatMap((chain) => {
      return _createChainEdges(chain, "horizontal");
    }),
  ];
  return _createSymmetricNeighbors(ALL_STATIC_IDS, edges);
}
