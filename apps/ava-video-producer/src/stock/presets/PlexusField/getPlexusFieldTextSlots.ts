import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import { getEyebrowTextSlot } from "../../graphics-common/getSharedGraphicTextSlots";
import {
  HEADING_Y,
  FOOTER_Y,
} from "../../graphics-networks/PlexusField/PlexusField.constants";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { PlexusFieldInput } from "./PlexusField.schema";

function _getRawSlot(
  theme: ResolvedVideoTheme,
  slotId: string,
  fieldPath: ReadonlyArray<string | number>,
  role: "heading" | "footnote",
  text: string,
  x: number,
  y: number,
  anchor: "start" | "end",
  width: number,
): SingleLineTextSlot {
  return {
    item: "plexus-field",
    slotId,
    fieldPath,
    tokenPath: `text.graphic.${role}`,
    text,
    ...getEffectiveStockTextStyle({
      role: theme.semantic.text.graphic[role],
      codeRole: theme.semantic.text.graphic.code,
      fontSizes: theme.mantine.fontSizes,
    }),
    policy: "single-line",
    x,
    y,
    anchor,
    width,
  };
}

function _getFooterSlots(
  input: PlexusFieldInput,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot[] {
  const copy = LEGACY_DISPLAY_COPY["plexus-field"];
  const margin = theme.semantic.layout.graphic.margin;
  return [
    {
      ..._getRawSlot(
        theme,
        "footer.particleCount",
        ["particleCount"],
        "footnote",
        getStockDisplayCopyFromDescriptor({
          descriptor: copy.particleCount,
          values: { count: input.particleCount },
        }),
        margin,
        FOOTER_Y,
        "start",
        480 - margin,
      ),
      classicValidation: { policy: "unbounded" },
    },
    {
      ..._getRawSlot(
        theme,
        "footer.deterministicField",
        ["displayCopy", "deterministicField"],
        "footnote",
        getStockDisplayCopyFromDescriptor({
          descriptor: copy.deterministicField,
        }),
        960 - margin,
        FOOTER_Y,
        "end",
        480 - margin,
      ),
      classicValidation: { policy: "unbounded" },
    },
  ];
}

/** Every fixed and authored PlexusField string, in its SVG paint order. */
export function getPlexusFieldTextSlots({
  input,
  theme,
}: StockTextSlotContext<PlexusFieldInput>): readonly SingleLineTextSlot[] {
  const copy = LEGACY_DISPLAY_COPY["plexus-field"];
  const margin = theme.semantic.layout.graphic.margin;
  return [
    getEyebrowTextSlot({
      theme,
      text: getStockDisplayCopyFromDescriptor({
        descriptor: copy.ambientConnections,
      }),
      identity: {
        item: "plexus-field",
        slotId: "header.ambientConnections",
        fieldPath: ["displayCopy", "ambientConnections"],
        tokenPath: "text.graphic.eyebrow",
      },
    }),
    {
      ..._getRawSlot(
        theme,
        "heading",
        ["heading"],
        "heading",
        input.heading,
        margin,
        HEADING_Y,
        "start",
        832,
      ),
      classicReference: { fontId: "arial", fontSize: 22 },
    },
    ..._getFooterSlots(input, theme),
  ];
}
