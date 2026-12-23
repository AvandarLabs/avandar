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
  margin,
  input,
}: Readonly<Pick<Props, "margin" | "input">>): ReactNode {
  return (
    <>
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
        x={margin}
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
    </>
  );
}
