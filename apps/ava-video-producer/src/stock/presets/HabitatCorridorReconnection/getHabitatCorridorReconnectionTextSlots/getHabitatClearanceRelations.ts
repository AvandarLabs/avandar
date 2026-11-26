import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../HabitatCorridorReconnection.schema";

function _getHeaderAndPlanRelations(stageId: string): StockTextNeighbors[] {
  return [
    {
      slotId: "copy.map",
      right: [stageId],
      below: ["decision.actorLabel", "corridor.label"],
    },
    {
      slotId: stageId,
      left: ["copy.map"],
      below: ["decision.actionLabel", "corridor.label"],
    },
    {
      slotId: "decision.actorLabel",
      above: ["copy.map"],
      right: ["decision.actionLabel"],
      below: ["corridor.label", "patches.0.label"],
    },
    {
      slotId: "decision.actionLabel",
      above: [stageId],
      left: ["decision.actorLabel"],
      below: ["corridor.label", "copy.lengthUnit", "patches.1.label"],
    },
    {
      slotId: "corridor.label",
      above: [
        "copy.map",
        stageId,
        "decision.actorLabel",
        "decision.actionLabel",
      ],
      below: ["corridor.dimensions", "copy.crossing"],
    },
  ];
}

function _getMidPlanRelations(): StockTextNeighbors[] {
  return [
    {
      slotId: "patches.0.label",
      above: ["decision.actorLabel"],
      right: ["corridor.dimensions", "copy.crossing"],
    },
    {
      slotId: "corridor.dimensions",
      above: ["corridor.label"],
      left: ["patches.0.label"],
      right: ["copy.lengthUnit", "patches.1.label"],
      below: ["copy.crossing"],
    },
    {
      slotId: "copy.lengthUnit",
      above: ["decision.actionLabel"],
      left: ["corridor.dimensions"],
      right: ["patches.1.label"],
    },
    {
      slotId: "patches.1.label",
      above: ["decision.actionLabel"],
      left: ["corridor.dimensions", "copy.lengthUnit", "copy.crossing"],
    },
    {
      slotId: "copy.crossing",
      above: ["corridor.label", "corridor.dimensions"],
      left: ["patches.0.label"],
      right: ["patches.1.label"],
    },
  ];
}

function _getLowerPlanRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const belowLower = input.showIllustrativeTraversal
    ? ["copy.traversal"]
    : input.showLandBalance
      ? ["copy.habitat", "copy.otherLand", "copy.areaUnit"]
      : ["copy.areaUnit"];
  return [
    {
      slotId: "patches.0.areaHa",
      right: ["copy.barrier", "patches.1.areaHa"],
      below: belowLower,
    },
    {
      slotId: "copy.barrier",
      left: ["patches.0.areaHa"],
      right: ["patches.1.areaHa"],
      below: belowLower,
    },
    {
      slotId: "patches.1.areaHa",
      left: ["patches.0.areaHa", "copy.barrier"],
      below: belowLower,
    },
    ...(input.showIllustrativeTraversal
      ? [
          {
            slotId: "copy.traversal",
            above: ["patches.0.areaHa", "copy.barrier", "patches.1.areaHa"],
            below: input.showLandBalance
              ? ["copy.habitat", "copy.otherLand", "copy.areaUnit"]
              : ["copy.areaUnit"],
          },
        ]
      : []),
  ];
}

function _getLandBalanceTermRelations(
  aboveLand: readonly string[],
): StockTextNeighbors[] {
  return [
    {
      slotId: "copy.habitat",
      above: aboveLand,
      right: ["copy.otherLand", "copy.areaUnit"],
      below: ["landBalance.habitat"],
    },
    {
      slotId: "copy.otherLand",
      above: aboveLand,
      left: ["copy.habitat"],
      right: ["copy.areaUnit"],
      below: ["landBalance.otherLand"],
    },
    {
      slotId: "copy.areaUnit",
      above: aboveLand,
      left: ["copy.habitat", "copy.otherLand"],
      below: ["landBoundaryHa"],
    },
  ];
}

function _getLandBalanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const aboveLand = input.showIllustrativeTraversal
    ? ["copy.traversal"]
    : ["patches.0.areaHa", "copy.barrier", "patches.1.areaHa"];
  if (!input.showLandBalance) {
    return [
      { slotId: "copy.areaUnit", above: aboveLand, below: ["copy.disclaimer"] },
      { slotId: "copy.disclaimer", above: ["copy.areaUnit"] },
    ];
  }
  return [
    ..._getLandBalanceTermRelations(aboveLand),
    {
      slotId: "landBalance.habitat",
      above: ["copy.habitat"],
      right: ["landBalance.otherLand", "landBoundaryHa"],
      below: ["copy.disclaimer"],
    },
    {
      slotId: "landBalance.otherLand",
      above: ["copy.otherLand"],
      left: ["landBalance.habitat"],
      right: ["landBoundaryHa"],
      below: ["copy.disclaimer"],
    },
    {
      slotId: "landBoundaryHa",
      above: ["copy.areaUnit"],
      left: ["landBalance.habitat", "landBalance.otherLand"],
      below: ["copy.disclaimer"],
    },
    {
      slotId: "copy.disclaimer",
      above: ["landBalance.habitat", "landBalance.otherLand", "landBoundaryHa"],
    },
  ];
}

/**
 * Declares symmetric, transitive text-to-text clearance relations among all
 * mounted `habitat-corridor-reconnection` slots.
 */
export function getHabitatClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const stageId = `copy.${input.decision.stage}`;
  return [
    ..._getHeaderAndPlanRelations(stageId),
    ..._getMidPlanRelations(),
    ..._getLowerPlanRelations(input),
    ..._getLandBalanceRelations(input),
  ];
}
