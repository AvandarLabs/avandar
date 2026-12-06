import { VIDEO_FONT_REGISTRY } from "../../../../videoTheme/videoFontRegistry/VideoFonts";
import { FitText } from "../../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AcknowledgementMark } from "./AcknowledgementMark";
import { type Props } from "./HandoverAcknowledgementShared.types";
import type { ReactNode } from "react";
/**
 * The authored mark acknowledges the counted list after physical selection
 * ends.
 */
export function HandoverAcknowledgement({
  input,
  frame,
  accent,
  container,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { fontId } = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  return (
    <g
      opacity={motion.reveal(frame, 114)}
      data-acknowledgement={input.acknowledgementMark}
    >
      <FitText
        fit={{
          slotId: "receiptLabels.acknowledgement",
          fieldPath: ["receiptLabels", "acknowledgement"],
          // Classic keeps the authored width and line count.
          container:
            VIDEO_FONT_REGISTRY[fontId].source === "curated"
              ? container
              : undefined,
        }}
        text={input.receiptLabels.acknowledgement}
        x={718}
        y={510}
        width={188}
        fontSize={12}
        maxLines={3}
        normalizeWhitespace
        breakLongWords
      />
      <AcknowledgementMark
        input={input}
        accent={accent}
        container={container}
      />
    </g>
  );
}
