import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { getEyebrowTextPosition } from "../../graphics-common/getSharedGraphicTextSlots";
import { GRAPHIC_WIDTH } from "../../graphics-common/graphicCanvas.constants";
import { Pill } from "../../graphics-common/Pill";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { COUNT_PILL_TOP, COUNT_PILL_WIDTH } from "./NetworkGraph.constants";
import type { NetworkHeadingData } from "./NetworkGraph.types";
import type { ReactNode } from "react";

type Props = NetworkHeadingData;

/** Renders the network heading. The eyebrow must clear the count pill. */
export function NetworkHeading(options: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const pillX =
    GRAPHIC_WIDTH - options.layout.graphic.margin - COUNT_PILL_WIDTH;
  const origin = getEyebrowTextPosition({
    origin: options.layout.graphic.eyebrowOrigin,
  });
  const strokeInset = theme.components.Pill.strokeAlpha > 0 ? 0.5 : 0;
  return (
    <>
      <Eyebrow
        fit={{
          slotId: "header.relationshipNetwork",
          fieldPath: ["displayCopy", "relationshipNetwork"],
          bounds: {
            x: origin.x,
            y: 0,
            width: pillX - strokeInset - origin.x,
            height: COUNT_PILL_TOP + theme.components.Pill.height + strokeInset,
          },
          unsupportedGeometry: theme.semantic.sketch.box.roughness
            ? "rough-pill"
            : undefined,
        }}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["network-graph"].relationshipNetwork,
        })}
      </Eyebrow>
      <Pill
        fit={{ slotId: "header.nodeCount", fieldPath: ["nodes"] }}
        x={pillX}
        y={COUNT_PILL_TOP}
        width={COUNT_PILL_WIDTH}
        text={getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["network-graph"].nodeCount,
          values: {
            count: String(options.input.nodes.length).padStart(2, "0"),
          },
        })}
        color={options.accent}
      />
    </>
  );
}
