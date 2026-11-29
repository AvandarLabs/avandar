import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getBoundaryZoneFirstCell } from "./BoundaryRegroupingEffectTextGeometry";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { getGroupingFromCells } from "./getGroupingFromCells";
import type { ReactNode } from "react";

type Props = {
  zone: ReturnType<typeof getGroupingFromCells>[number];
  groupingIndex: 0 | 1;
  accent: string;
  slots: readonly TextSlot[];
};

function _createZoneSlotIds(
  groupingIndex: 0 | 1,
  zoneIndex: number,
): readonly string[] {
  const prefix = `groupings.${groupingIndex}.zones.${zoneIndex}`;
  return [
    `${prefix}.cellKey`,
    `${prefix}.summaryKey`,
    `${prefix}.label`,
    `${prefix}.fraction`,
    `${prefix}.value`,
  ];
}

/** Matching visible keys attach each arithmetic summary to its zone seam. */
export function GroupingZone({
  zone,
  groupingIndex,
  accent,
  slots,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const cell = getBoundaryZoneFirstCell(zone.cells);
  const color = [accent, tokens.color.accentAlt, tokens.color.highlight][
    zone.zoneIndex
  ];
  return (
    <g
      data-zone-summary={zone.id}
      data-records={zone.records}
      data-population={zone.population}
      data-value={zone.value}
    >
      <SketchedShape
        shape={{
          kind: "circle",
          cx: 70 + cell.column * 120,
          cy: 150 + cell.row * 110,
          r: 9,
        }}
        profile={tokens.sketch.shape}
        data-zone-key={zone.id}
        fill={tokens.color.elevated}
        stroke={color}
      />
      <CheckedLabels
        slots={slots}
        ids={_createZoneSlotIds(groupingIndex, zone.zoneIndex)}
      />
    </g>
  );
}
