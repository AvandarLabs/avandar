import { propEq } from "@avandar/utils";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LocalQuerySum } from "./LocalQuerySum";
import { LocalResultCategory } from "./LocalResultCategory";
import { useLocalDeviceFrame } from "./useLocalDeviceFrame";
import type { Input } from "./SchemaPlanLocalExecution.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };
/**
 * Exact equality membership and finite local sum stay beside the retained
 * table.
 */
export function LocalQueryResult({
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const box = useLocalDeviceFrame();
  const { fontId } = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const container = {
    left: box.x,
    top: box.y,
    width: box.width,
    height: box.height,
    radius: box.rx,
    stroke: box.strokeWidth / 2,
  };
  const result = input.rows
    .filter(propEq("category", input.request.selectedCategory))
    .reduce((sum, { value }) => {
      return sum + value;
    }, 0);
  return (
    <g>
      <LabelSlots
        fits={[
          {
            slotId: "boundaryLabels.result",
            fieldPath: ["boundaryLabels", "result"],
            container:
              VIDEO_FONT_REGISTRY[fontId].source === "curated"
                ? container
                : undefined,
          },
        ]}
        labels={[[input.boundaryLabels.result, 360, 120, 190, 14, 4]]}
      />
      <LocalQuerySum {...{ result, accent, container }} />
      <LocalResultCategory
        category={input.request.selectedCategory}
        container={container}
        accent={accent}
      />
    </g>
  );
}
