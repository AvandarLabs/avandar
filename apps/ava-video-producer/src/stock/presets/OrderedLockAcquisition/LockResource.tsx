import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { LockLiteral } from "./LockLiteral";
import { TILE_CORNER } from "./lockShape";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { ReactNode } from "react";

type Props = {
  resource: Input["resources"][number];
  index: number;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
};

function _createResourceContainer(index: number, radius: number) {
  return {
    left: 340 + index * 260,
    top: 55,
    width: 240,
    height: 84,
    radius,
    stroke: 0.5,
  };
}

function _getResourceFit({
  index,
  field,
  container,
}: Readonly<{
  index: number;
  field: "label" | "id";
  container: ReturnType<typeof _createResourceContainer>;
}>) {
  return {
    slotId: `resources.${index}.${field}`,
    fieldPath: ["resources", index, field],
    container,
  };
}

/** Paints the exact resource label and literal identity in its home tray. */
export function LockResource({
  resource,
  index,
  tokens,
  scales,
}: Readonly<Props>): ReactNode {
  const container = _createResourceContainer(index, scales.corner(TILE_CORNER));
  return (
    <g>
      <StockRect
        x={340 + index * 260}
        y={55}
        width={240}
        height={84}
        rx={scales.corner(TILE_CORNER)}
        fill={tokens.color.elevated}
        stroke={tokens.color.line}
      />
      <LabelSlots
        fits={[_getResourceFit({ index, field: "label", container })]}
        labels={[[resource.label, 350 + index * 260, 72, 190, 14, 3]]}
      />
      <LockLiteral
        value={resource.id}
        x={350 + index * 260}
        y={128}
        fit={_getResourceFit({ index, field: "id", container })}
      />
    </g>
  );
}
