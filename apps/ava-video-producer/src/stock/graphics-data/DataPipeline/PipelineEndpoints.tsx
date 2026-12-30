import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { FOOTER_Y } from "./DataPipeline.constants";
import type { Drawing } from "./DataPipeline.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** The words at both ends of the rail of `DataPipeline`. */
export function PipelineEndpoints({
  layout,
  frameOpacity,
  accent,
}: Readonly<Pick<Props, "layout" | "frameOpacity" | "accent">>): ReactNode {
  return (
    <g opacity={frameOpacity}>
      <Text
        role="meta"
        x={layout.words.left}
        y={FOOTER_Y}
        fit={{
          slotId: "displayCopy.input",
          fieldPath: ["displayCopy", "input"],
        }}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["data-pipeline"].input,
        })}
      </Text>
      <Text
        role="meta"
        x={layout.words.right}
        y={FOOTER_Y}
        fill={accent}
        anchor="end"
        fit={{
          slotId: "displayCopy.output",
          fieldPath: ["displayCopy", "output"],
        }}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["data-pipeline"].output,
        })}
      </Text>
    </g>
  );
}
