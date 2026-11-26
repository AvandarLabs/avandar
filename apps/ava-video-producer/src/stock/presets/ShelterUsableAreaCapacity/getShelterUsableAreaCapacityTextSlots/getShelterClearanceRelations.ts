import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";

const ROLES = ["sleeping", "circulation", "storage", "closed"] as const;

const STATIC_RELATIONS: readonly StockTextNeighbors[] = [
  {
    slotId: "copy.context",
    below: [
      "copy.gross",
      "values.gross",
      "roleLegend.sleeping.index",
      "copy.sleeping",
      "roleLegend.sleeping.area",
    ],
  },
  {
    slotId: "copy.gross",
    above: ["copy.context"],
    right: ["values.gross"],
    below: ["copy.usable"],
  },
  {
    slotId: "values.gross",
    above: ["copy.context"],
    left: ["copy.gross"],
    right: ["roleLegend.sleeping.index"],
    below: ["values.usable"],
  },
  {
    slotId: "copy.usable",
    above: ["copy.gross"],
    right: ["values.usable"],
    below: ["copy.benchmark"],
  },
  {
    slotId: "values.usable",
    above: ["values.gross"],
    left: ["copy.usable"],
    right: ["copy.capacity"],
    below: ["copy.benchmark"],
  },
  {
    slotId: "copy.benchmark",
    above: ["copy.usable", "values.usable"],
    below: ["illustrativeAreaPerPlace"],
    right: ["values.equivalents", "copy.shortfall"],
  },
  {
    slotId: "illustrativeAreaPerPlace",
    above: ["copy.benchmark"],
    below: ["copy.areaUnit"],
    right: ["copy.shortfall", "values.shortfall"],
  },
  {
    slotId: "copy.areaUnit",
    above: ["illustrativeAreaPerPlace"],
    right: ["values.shortfall"],
  },
  {
    slotId: "copy.capacity",
    above: ["roleLegend.closed.index", "copy.closed", "roleLegend.closed.area"],
    left: ["values.usable"],
    right: ["copy.demand"],
    below: ["values.equivalents"],
  },
  {
    slotId: "values.equivalents",
    above: ["copy.capacity"],
    left: ["copy.benchmark"],
    right: ["registeredPeople"],
    below: ["copy.shortfall"],
  },
  {
    slotId: "copy.demand",
    above: ["roleLegend.closed.index", "copy.closed", "roleLegend.closed.area"],
    left: ["copy.capacity"],
    below: ["registeredPeople"],
  },
  {
    slotId: "registeredPeople",
    above: ["copy.demand"],
    left: ["values.equivalents"],
    below: ["copy.spare"],
  },
  {
    slotId: "copy.shortfall",
    above: ["values.equivalents"],
    left: ["copy.benchmark", "illustrativeAreaPerPlace"],
    right: ["copy.spare"],
    below: ["values.shortfall"],
  },
  {
    slotId: "values.shortfall",
    above: ["copy.shortfall"],
    left: ["illustrativeAreaPerPlace", "copy.areaUnit"],
    right: ["values.spare"],
  },
  {
    slotId: "copy.spare",
    above: ["registeredPeople"],
    left: ["copy.shortfall"],
    below: ["values.spare"],
  },
  {
    slotId: "values.spare",
    above: ["copy.spare"],
    left: ["values.shortfall"],
  },
];

function _getRoleLegendRelations(): StockTextNeighbors[] {
  return ROLES.flatMap((role, index): StockTextNeighbors[] => {
    const aboveRole = index === 0 ? undefined : ROLES[index - 1];
    const belowRole = index === ROLES.length - 1 ? undefined : ROLES[index + 1];
    const belowFinal = ["copy.capacity", "copy.demand"];
    return [
      {
        slotId: `roleLegend.${role}.index`,
        above: aboveRole ? [`roleLegend.${aboveRole}.index`] : ["copy.context"],
        below: belowRole ? [`roleLegend.${belowRole}.index`] : belowFinal,
        ...(index === 0 ? { left: ["values.gross"] } : {}),
        right: [`copy.${role}`],
      },
      {
        slotId: `copy.${role}`,
        above: aboveRole ? [`copy.${aboveRole}`] : ["copy.context"],
        below: belowRole ? [`copy.${belowRole}`] : belowFinal,
        left: [`roleLegend.${role}.index`],
        right: [`roleLegend.${role}.area`],
      },
      {
        slotId: `roleLegend.${role}.area`,
        above: aboveRole ? [`roleLegend.${aboveRole}.area`] : ["copy.context"],
        below: belowRole ? [`roleLegend.${belowRole}.area`] : belowFinal,
        left: [`copy.${role}`],
      },
    ];
  });
}

/**
 * Declares symmetric directional clearance relations across context, gross,
 * role legend, usable measures, and capacity summary slots.
 */
export function getShelterClearanceRelations(): StockTextNeighbors[] {
  return [...STATIC_RELATIONS, ..._getRoleLegendRelations()];
}
