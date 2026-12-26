import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { GRAPHIC_WIDTH } from "../../graphics-common/graphicCanvas.constants";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CAPTION_Y, PANEL_WIDTH } from "./SchemaMapping.constants";
import { SchemaMappings } from "./SchemaMappings";
import { SchemaPanel } from "./SchemaPanel";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { SchemaMappingInput } from "../../presets/SchemaMapping/SchemaMapping.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: SchemaMappingInput };
const SCHEMA_MAPPING_FIT = {
  slotId: "displayCopy.schemaMapping",
  fieldPath: ["displayCopy", "schemaMapping"],
} as const;
const CONNECTIONS_FIT = {
  slotId: "displayCopy.differentNamesExplicitConnections",
  fieldPath: ["displayCopy", "differentNamesExplicitConnections"],
} as const;

/** Draws the bounded authored schema-mapping study at an explicit frame. */
export function SchemaMapping({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { layout } = GraphicThemeHooks.useGraphicTokens();
  const left = layout.graphic.margin;
  const right = GRAPHIC_WIDTH - layout.graphic.margin - PANEL_WIDTH;
  const copy = LEGACY_DISPLAY_COPY["schema-mapping"];
  return (
    <g>
      <Eyebrow fit={SCHEMA_MAPPING_FIT}>
        {getStockDisplayCopyFromDescriptor({ descriptor: copy.schemaMapping })}
      </Eyebrow>
      <SchemaPanel x={left} title={input.sourceLabel} frame={frame} index={0} />
      <SchemaPanel
        x={right}
        title={input.targetLabel}
        frame={frame}
        index={1}
      />
      <SchemaMappings {...{ input, frame, accent, left, right }} />
      <Text
        role="note"
        x={GRAPHIC_WIDTH / 2}
        y={CAPTION_Y}
        anchor="middle"
        fit={CONNECTIONS_FIT}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: copy.differentNamesExplicitConnections,
        })}
      </Text>
    </g>
  );
}
