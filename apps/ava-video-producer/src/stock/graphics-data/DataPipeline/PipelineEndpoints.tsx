import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Text } from "../../graphics-common/Text";
import { getDataPipelineHeaderLayout } from "../../presets/DataPipeline/getDataPipelineHeaderLayout";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Drawing } from "./DataPipeline.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the pipeline endpoints layer for DataPipeline. */
export function PipelineEndpoints(props: Readonly<Props>): ReactNode {
  const { input, output } = getDataPipelineHeaderLayout({
    heading: props.input.heading,
    theme: GraphicThemeHooks.useGraphicTheme(),
  });
  return (
    <>
      <Text role="meta" x={input.x} y={input.y} slotContext={input}>
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["data-pipeline"].input,
        })}
      </Text>
      <Text
        role="meta"
        x={output.x}
        y={output.y}
        slotContext={output}
        fill={props.accent}
        anchor="end"
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["data-pipeline"].output,
        })}
      </Text>
    </>
  );
}
