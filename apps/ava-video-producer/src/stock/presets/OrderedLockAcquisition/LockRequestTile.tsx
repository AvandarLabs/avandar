import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { LockLiteral } from "./LockLiteral";
import { TILE_CORNER } from "./lockShape";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { ReactNode } from "react";

type Props = {
  resourceId: string;
  operation: Input["operations"][number];
  resource: Input["resources"][number];
  canonicalIndex: number;
  index: number;
  requestIndex: number;
  x: number;
  arc: number;
  y: number;
  sorting: number;
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
};

function _createTileContainer(x: number, y: number, radius: number) {
  return { left: x, top: y, width: 200, height: 94, radius, stroke: 0.5 };
}

function _getTileLabelFit({
  prefix,
  canonicalIndex,
  container,
}: Readonly<{
  prefix: string;
  canonicalIndex: number;
  container: ReturnType<typeof _createTileContainer>;
}>) {
  return {
    slotId: `${prefix}.label`,
    fieldPath: ["resources", canonicalIndex, "label"],
    container,
  };
}

/** Each literal request keeps its keyed tile and original SVG contents. */
export function LockRequestTile(props: Readonly<Props>): ReactNode {
  const { resourceId, operation, resource, canonicalIndex, index } = props;
  const { requestIndex, x, arc, y, sorting, accent, tokens, scales } = props;
  const container = _createTileContainer(
    x,
    y + arc,
    scales.corner(TILE_CORNER),
  );
  const prefix = `operations.${index}.requests.${requestIndex}`;
  return (
    <g data-request-resource={resourceId} data-request-operation={operation.id}>
      <StockRect
        data-request-tile={resourceId}
        x={x}
        y={y + arc}
        width={200}
        height={94}
        rx={scales.corner(TILE_CORNER)}
        fill={tokens.color.surface}
        stroke={sorting === 1 ? accent : tokens.color.line}
      />
      <LabelSlots
        fits={[_getTileLabelFit({ prefix, canonicalIndex, container })]}
        labels={[[resource.label, x + 12, y + 20 + arc, 176, 14, 3]]}
      />
      <LockLiteral
        value={resourceId}
        x={x + 12}
        y={y + 82 + arc}
        fit={{
          slotId: `${prefix}.id`,
          fieldPath: ["operations", index, "requestedIds", requestIndex],
          container,
        }}
      />
    </g>
  );
}
