import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useLedgerCasingContainer } from "./useLedgerCasingContainer";
import type { Input } from "./OfflineLedger.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input };
function _createCaptions(frame: number, input: Input) {
  const connection = frame < 36 ? "connected" : "offline";
  return [
    { key: connection, text: input.copy[connection], y: 65 },
    { key: "surfaceLabel", text: input.surfaceLabel, y: 146 },
    ...(frame >= 44
      ? [{ key: "storage", text: input.copy.storage, y: 514 }]
      : []),
    ...(frame >= 108
      ? [{ key: "retained", text: input.copy.retained, y: 546 }]
      : []),
    { key: "example", text: input.copy.example, y: 580 },
  ];
}

/** Captions change with connectivity while the completed work remains. */
export function LedgerCopy({ frame, input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const isCurated =
    VIDEO_FONT_REGISTRY[tokens.text.graphic.data.fontId].source === "curated";
  const container = useLedgerCasingContainer(input.deviceShape);
  if (!input.showLabels) {
    return undefined;
  }
  const captions = _createCaptions(frame, input);
  return (
    <g>
      {captions.map(({ key, text, y }) => {
        const fieldPath = key === "surfaceLabel" ? [key] : ["copy", key];
        return (
          <FitText
            key={y}
            text={text}
            fit={{
              slotId: fieldPath.join("."),
              fieldPath,
              container:
                isCurated && key === "surfaceLabel" ? container : undefined,
            }}
            x={480}
            y={y}
            width={600}
            fontSize={14}
            maxLines={2}
            anchor="middle"
            normalizeWhitespace
            breakLongWords
            color={y === 580 ? tokens.color.textMuted : tokens.color.text}
          />
        );
      })}
    </g>
  );
}
