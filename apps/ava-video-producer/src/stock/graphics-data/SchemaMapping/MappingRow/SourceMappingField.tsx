import { Arrive } from "../../../graphics-common/Arrive/Arrive";
import { DrawPath } from "../../../graphics-common/DrawPath";
import { getSchemaMappingRowSlots } from "../../../presets/SchemaMapping/getSchemaMappingRowSlots";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FieldRow } from "../FieldRow";
import { SOURCE_ROW_CUE } from "../SchemaMapping.constants";
import type { SourceMappingFieldData } from "./MappingRow.types";
import type { ReactNode } from "react";

type Props = SourceMappingFieldData;

/** Renders the source mapping field layer for MappingRow. */
export function SourceMappingField(options: Readonly<Props>): ReactNode {
  const slots = getSchemaMappingRowSlots({
    mapping: {
      source: options.row.label,
      target: options.row.target,
      type: options.row.type,
    },
    index: options.index,
    theme: GraphicThemeHooks.useGraphicTheme(),
  });
  return (
    <>
      <Arrive frame={options.frame} at={SOURCE_ROW_CUE} index={options.index}>
        <FieldRow
          {...options.field}
          textSlot={slots.source}
          x={options.left}
          portX={options.sourceX}
          label={options.row.label}
          isPortFirst={false}
        />
      </Arrive>
      <DrawPath
        curve={{
          from: { x: options.sourceX, y: options.y },
          to: { x: options.right, y: options.y },
        }}
        frame={options.frame}
        at={options.cue}
        color={options.color}
        opacity={options.style.edgeAlpha}
      />
    </>
  );
}
