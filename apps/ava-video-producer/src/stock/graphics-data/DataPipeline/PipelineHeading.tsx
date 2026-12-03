import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { Text } from "../../graphics-common/Text";
import { getDataPipelineHeaderLayout } from "../../presets/DataPipeline/getDataPipelineHeaderLayout";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Drawing } from "./DataPipeline.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the pipeline heading layer for DataPipeline. */
export function PipelineHeading({ input }: Readonly<Props>): ReactNode {
  const { eyebrow, heading } = getDataPipelineHeaderLayout({
    heading: input.heading,
    theme: GraphicThemeHooks.useGraphicTheme(),
  });
  return (
    <>
      <Eyebrow fit={getFitFromSlot(eyebrow)}>
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["data-pipeline"].dataPipeline,
        })}
      </Eyebrow>
      <Text
        role="display"
        x={heading.x}
        y={heading.y}
        fit={getFitFromSlot(heading)}
      >
        {input.heading}
      </Text>
    </>
  );
}
