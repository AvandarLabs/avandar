import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import { getEyebrowTextSlot } from "../../graphics-common/getSharedGraphicTextSlots";
import { CAPTION_Y } from "../../graphics-data/SchemaMapping/SchemaMapping.constants";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Constant schema mapping heading and note in their actual authored roles. */
export function getSchemaMappingStaticTextSlots(
  theme: ResolvedVideoTheme,
): SchemaMappingStaticTextSlots {
  const copy = LEGACY_DISPLAY_COPY["schema-mapping"];
  const field = "differentNamesExplicitConnections";
  return {
    heading: getEyebrowTextSlot({
      theme,
      text: getStockDisplayCopyFromDescriptor({
        descriptor: copy.schemaMapping,
      }),
      identity: {
        item: "schema-mapping",
        slotId: "header.schemaMapping",
        fieldPath: ["displayCopy", "schemaMapping"],
        tokenPath: "text.graphic.eyebrow",
      },
    }),
    caption: {
      item: "schema-mapping",
      slotId: `caption.${field}`,
      fieldPath: ["displayCopy", field],
      tokenPath: "text.graphic.note",
      text: getStockDisplayCopyFromDescriptor({ descriptor: copy[field] }),
      ...getEffectiveStockTextStyle({
        role: theme.semantic.text.graphic.note,
        codeRole: theme.semantic.text.graphic.code,
        fontSizes: theme.mantine.fontSizes,
      }),
      policy: "single-line",
      classicValidation: { policy: "unbounded" },
      x: 480,
      y: CAPTION_Y,
      anchor: "middle",
      width: 960 - theme.semantic.layout.graphic.margin * 2,
      availableBounds: {
        x: theme.semantic.layout.graphic.margin,
        y: 506,
        width: 960 - theme.semantic.layout.graphic.margin * 2,
        height: 600 - 506,
      },
    },
  };
}

type SchemaMappingStaticTextSlots = Readonly<{
  heading: SingleLineTextSlot;
  caption: SingleLineTextSlot;
}>;
