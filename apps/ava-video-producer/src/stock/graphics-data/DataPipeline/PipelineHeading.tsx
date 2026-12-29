import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { HEADING_Y } from "./DataPipeline.constants";
import type { Drawing } from "./DataPipeline.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the pipeline heading layer for DataPipeline. */
export function PipelineHeading({
  tokens,
  frameOpacity,
  input,
}: Readonly<Pick<Props, "tokens" | "frameOpacity" | "input">>): ReactNode {
  return (
    <g opacity={frameOpacity}>
      <Eyebrow
        fit={{
          slotId: "displayCopy.dataPipeline",
          fieldPath: ["displayCopy", "dataPipeline"],
        }}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["data-pipeline"].dataPipeline,
        })}
      </Eyebrow>
      <Text
        role="display"
        x={tokens.layout.graphic.margin}
        y={HEADING_Y}
        fit={{
          slotId: "heading",
          fieldPath: ["heading"],
          width: 832,
          classicReference: { fontId: "arial", fontSize: 32, width: 832 },
        }}
      >
        {input.heading}
      </Text>
    </g>
  );
}
