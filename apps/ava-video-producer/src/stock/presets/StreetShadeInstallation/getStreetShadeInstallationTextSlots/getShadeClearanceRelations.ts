import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../StreetShadeInstallation.schema";

type ShadeSlotGroups = Readonly<{
  stageId: string;
  headerRow3Ids: readonly string[];
  allHeaderIds: readonly string[];
  zoneIds: readonly string[];
  legendColumns: ReadonlyArray<readonly string[]>;
  allLegendIds: readonly string[];
  footerIds: readonly string[];
}>;

function _buildSlotGroups(input: Readonly<Input>): ShadeSlotGroups {
  const stageId = `copy.${input.decision.stage}`;
  const headerRow3Ids = ["copy.existing", "copy.added", stageId];
  const allHeaderIds = [
    "copy.map",
    "referenceCondition",
    "decision.actorLabel",
    "decision.actionLabel",
    ...headerRow3Ids,
  ];
  const zoneIds = input.zones.map((_zone, index) => {
    return `zones.${index}.label`;
  });
  const legendColumns = input.installations.map((_item, index) => {
    return [`installations.${index}.label`, `installations.${index}.zoneLabel`];
  });
  return {
    stageId,
    headerRow3Ids,
    allHeaderIds,
    zoneIds,
    legendColumns,
    allLegendIds: legendColumns.flat(),
    footerIds: input.showAreaBalance
      ? ["areaBalance", "copy.disclaimer"]
      : ["copy.disclaimer"],
  };
}

function _getHeaderRelations(groups: ShadeSlotGroups): StockTextNeighbors[] {
  const belowHeader = [
    ...groups.zoneIds,
    ...groups.allLegendIds,
    ...groups.footerIds,
  ];
  return [
    {
      slotId: "copy.map",
      right: ["referenceCondition"],
      below: ["decision.actorLabel", ...groups.headerRow3Ids, ...belowHeader],
    },
    {
      slotId: "referenceCondition",
      left: ["copy.map"],
      below: ["decision.actionLabel", ...groups.headerRow3Ids, ...belowHeader],
    },
    {
      slotId: "decision.actorLabel",
      above: ["copy.map"],
      right: ["decision.actionLabel"],
      below: [...groups.headerRow3Ids, ...belowHeader],
    },
    {
      slotId: "decision.actionLabel",
      above: ["referenceCondition"],
      left: ["decision.actorLabel"],
      below: [...groups.headerRow3Ids, ...belowHeader],
    },
    {
      slotId: "copy.existing",
      above: ["copy.map", "decision.actorLabel"],
      right: ["copy.added", groups.stageId],
      below: belowHeader,
    },
    {
      slotId: "copy.added",
      above: [
        "copy.map",
        "referenceCondition",
        "decision.actorLabel",
        "decision.actionLabel",
      ],
      left: ["copy.existing"],
      right: [groups.stageId],
      below: belowHeader,
    },
    {
      slotId: groups.stageId,
      above: ["referenceCondition", "decision.actionLabel"],
      left: ["copy.existing", "copy.added"],
      below: belowHeader,
    },
  ];
}

function _getZoneAndLegendRelations(
  groups: ShadeSlotGroups,
): StockTextNeighbors[] {
  const zoneRelations = groups.zoneIds.map((slotId, index) => {
    return {
      slotId,
      above: [...groups.allHeaderIds, ...groups.zoneIds.slice(0, index)],
      below: [
        ...groups.zoneIds.slice(index + 1),
        ...groups.allLegendIds,
        ...groups.footerIds,
      ],
    };
  });
  const aboveLegend = [...groups.allHeaderIds, ...groups.zoneIds];
  const legendRelations = groups.legendColumns.flatMap((column, index) => {
    const [labelId, zoneLabelId] = column;
    const leftColumns = groups.legendColumns.slice(0, index).flat();
    const rightColumns = groups.legendColumns.slice(index + 1).flat();
    return [
      {
        slotId: labelId,
        above: aboveLegend,
        left: leftColumns,
        right: rightColumns,
        below: [zoneLabelId, ...groups.footerIds],
      },
      {
        slotId: zoneLabelId,
        above: [...aboveLegend, labelId],
        left: leftColumns,
        right: rightColumns,
        below: groups.footerIds,
      },
    ];
  });
  return [...zoneRelations, ...legendRelations];
}

/**
 * Builds symmetric transitive text-to-text clearance relations across every
 * coexisting `street-shade-installation` header, zone, legend, and footer
 * slot.
 */
export function getShadeClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const groups = _buildSlotGroups(input);
  const aboveFooter = [
    ...groups.allHeaderIds,
    ...groups.zoneIds,
    ...groups.allLegendIds,
  ];
  return [
    ..._getHeaderRelations(groups),
    ..._getZoneAndLegendRelations(groups),
    ...(input.showAreaBalance
      ? [
          {
            slotId: "areaBalance",
            above: aboveFooter,
            below: ["copy.disclaimer"],
          },
          {
            slotId: "copy.disclaimer",
            above: [...aboveFooter, "areaBalance"],
          },
        ]
      : [{ slotId: "copy.disclaimer", above: aboveFooter }]),
  ];
}
