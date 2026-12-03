import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import { getEyebrowTextSlot } from "../../graphics-common/getSharedGraphicTextSlots";
import {
  HEADING_Y,
  FOOTER_Y,
} from "../../graphics-data/DataPipeline/DataPipeline.constants";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Pipeline headers and endpoints share authored margin and baselines. */
export function getDataPipelineHeaderLayout({
  heading,
  theme,
}: GetDataPipelineHeaderLayoutOptions): Readonly<{
  eyebrow: SingleLineTextSlot;
  heading: SingleLineTextSlot;
  input: SingleLineTextSlot;
  output: SingleLineTextSlot;
}> {
  const copy = LEGACY_DISPLAY_COPY["data-pipeline"];
  return {
    eyebrow: getEyebrowTextSlot({
      theme,
      text: getStockDisplayCopyFromDescriptor({
        descriptor: copy.dataPipeline,
      }),
      identity: {
        item: "data-pipeline",
        slotId: "header.dataPipeline",
        fieldPath: ["displayCopy", "dataPipeline"],
        tokenPath: "text.graphic.eyebrow",
      },
    }),
    heading: _getSlot({ theme, field: "heading", text: heading }),
    input: _getSlot({
      theme,
      field: "input",
      text: getStockDisplayCopyFromDescriptor({ descriptor: copy.input }),
    }),
    output: _getSlot({
      theme,
      field: "output",
      text: getStockDisplayCopyFromDescriptor({ descriptor: copy.output }),
    }),
  };
}
function _getSlot({ theme, field, text }: GetSlotOptions): SingleLineTextSlot {
  const margin = theme.semantic.layout.graphic.margin;
  const role = field === "heading" ? "display" : "meta";
  return {
    item: "data-pipeline",
    slotId: field === "heading" ? "heading" : `footer.${field}`,
    fieldPath: field === "heading" ? ["heading"] : ["displayCopy", field],
    tokenPath: `text.graphic.${role}`,
    text,
    ...getEffectiveStockTextStyle({
      role: theme.semantic.text.graphic[role],
      codeRole: theme.semantic.text.graphic.code,
      fontSizes: theme.mantine.fontSizes,
    }),
    policy: "single-line",
    x: field === "output" ? 960 - margin : margin,
    y: field === "heading" ? HEADING_Y : FOOTER_Y,
    anchor: field === "output" ? "end" : "start",
    width: 960 - margin * 2,
    availableBounds: { x: margin, y: 0, width: 960 - margin * 2, height: 600 },
    classicReference:
      field === "heading" ? { fontId: "arial", fontSize: 32 } : undefined,
  };
}

type GetDataPipelineHeaderLayoutOptions = Readonly<{
  heading: string;
  theme: ResolvedVideoTheme;
}>;

type GetSlotOptions = Readonly<{
  theme: ResolvedVideoTheme;
  field: "heading" | "input" | "output";
  text: string;
}>;
