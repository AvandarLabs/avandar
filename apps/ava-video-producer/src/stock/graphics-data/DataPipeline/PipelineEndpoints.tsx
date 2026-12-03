import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Text } from "../../graphics-common/Text";
import { getDataPipelineHeaderLayout } from "../../presets/DataPipeline/getDataPipelineHeaderLayout";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Drawing } from "./DataPipeline.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the pipeline endpoints layer for DataPipeline. */
export function PipelineEndpoints({
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { input: inputHeader, output } = getDataPipelineHeaderLayout({
    heading: input.heading,
    theme: GraphicThemeHooks.useGraphicTheme(),
  });
  return (
    <>
      <Text
        role="meta"
        x={inputHeader.x}
        y={inputHeader.y}
        fit={getFitFromSlot(inputHeader)}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["data-pipeline"].input,
        })}
      </Text>
      <Text
        role="meta"
        x={output.x}
        y={output.y}
        fit={getFitFromSlot(output)}
        fill={accent}
        anchor="end"
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["data-pipeline"].output,
        })}
      </Text>
    </>
  );
}
