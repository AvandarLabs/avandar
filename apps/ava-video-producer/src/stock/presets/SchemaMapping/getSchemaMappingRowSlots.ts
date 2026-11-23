import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import {
  FIRST_ROW_Y,
  ROW_STEP,
  ROW_INSET,
  ROW_WIDTH,
  FIELD_INSET,
  FIELD_BASELINE,
  ROW_HALF_HEIGHT,
  ROW_HEIGHT,
  TYPE_INSET,
  TYPE_BASELINE,
} from "../../graphics-data/SchemaMapping/SchemaMapping.constants";
import { getSchemaMappingPanelPosition } from "./getSchemaMappingPanelLayout";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { SchemaMappingInput } from "./SchemaMapping.schema";

/** Mapping rows retain their explicit authored vertical spacing. */
export function getSchemaMappingRowY(index: number): number {
  return FIRST_ROW_Y + index * ROW_STEP;
}
/** Source, target and type slots share the same row and panel positions. */
export function getSchemaMappingRowSlots({
  mapping,
  index,
  theme,
}: GetSchemaMappingRowSlotsOptions): Readonly<{
  source: SingleLineTextSlot;
  target: SingleLineTextSlot;
  type: SingleLineTextSlot;
}> {
  return {
    source: _getSlot({ text: mapping.source, field: "source", index, theme }),
    target: _getSlot({ text: mapping.target, field: "target", index, theme }),
    type: _getSlot({ text: mapping.type, field: "type", index, theme }),
  };
}
function _getSlot({
  text,
  field,
  index,
  theme,
}: GetSlotOptions): SingleLineTextSlot {
  const panelX = getSchemaMappingPanelPosition({
    index: field === "source" ? 0 : 1,
    theme,
  });
  const rowY = getSchemaMappingRowY(index);
  const role = field === "type" ? "detail" : "field";
  const width = field === "source" ? 240 : field === "target" ? 152 : 60;
  const x =
    panelX +
    ROW_INSET +
    (field === "type" ? ROW_WIDTH - TYPE_INSET : FIELD_INSET);
  return {
    item: "schema-mapping",
    slotId: `mappings.${index}.${field}`,
    fieldPath: ["mappings", index, field],
    tokenPath: `text.graphic.${role}`,
    text,
    ..._getStyle(theme, role),
    policy: "single-line",
    x,
    y: rowY + (field === "type" ? TYPE_BASELINE : FIELD_BASELINE),
    anchor: field === "type" ? "end" : "start",
    width,
    availableBounds: {
      x: field === "type" ? x - width : x,
      y: rowY - ROW_HALF_HEIGHT,
      width,
      height: ROW_HEIGHT,
    },
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-pill"
      : undefined,
    classicReference: {
      fontId: "courier",
      fontSize: field === "type" ? 12 : 17,
    },
  };
}

type GetSchemaMappingRowSlotsOptions = Readonly<{
  mapping: SchemaMappingInput["mappings"][number];
  index: number;
  theme: ResolvedVideoTheme;
}>;

type GetSlotOptions = Readonly<{
  text: string;
  field: "source" | "target" | "type";
  index: number;
  theme: ResolvedVideoTheme;
}>;

function _getStyle(theme: ResolvedVideoTheme, role: "detail" | "field") {
  return getEffectiveStockTextStyle({
    role: theme.semantic.text.graphic[role],
    codeRole: theme.semantic.text.graphic.code,
    fontSizes: theme.mantine.fontSizes,
  });
}
