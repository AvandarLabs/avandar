import { Arrive } from "../../../graphics-common/Arrive/Arrive";
import { Text } from "../../../graphics-common/Text";
import { getSchemaMappingRowSlots } from "../../../presets/SchemaMapping/getSchemaMappingRowSlots";
import { getFitFromSlot } from "../../../textFit/getFitFromSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FieldRow } from "../FieldRow";
import { MatchRing } from "../MatchRing";
import { TARGET_ROW_CUE } from "../SchemaMapping.constants";
import type { TargetMappingFieldData } from "./MappingRow.types";
import type { ReactNode } from "react";

type Props = TargetMappingFieldData;

/** Renders the target mapping field layer for MappingRow. */
export function TargetMappingField(options: Readonly<Props>): ReactNode {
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
      <MatchRing
        y={options.y}
        color={options.color}
        opacity={options.t}
        showCheck={options.row.showChecks}
      />
      <Arrive frame={options.frame} at={TARGET_ROW_CUE} index={options.index}>
        <FieldRow
          {...options.field}
          textSlot={slots.target}
          x={options.right}
          portX={options.right}
          label={options.row.target}
          isPortFirst
        />
        <Text
          role="detail"
          x={slots.type.x}
          y={slots.type.y}
          fit={getFitFromSlot(slots.type)}
          anchor="end"
        >
          {options.row.type}
        </Text>
      </Arrive>
    </>
  );
}
