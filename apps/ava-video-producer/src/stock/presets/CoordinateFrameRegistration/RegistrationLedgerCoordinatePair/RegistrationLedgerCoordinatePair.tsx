import { VIDEO_FONT_REGISTRY } from "../../../../videoTheme/videoFontRegistry/VideoFonts";
import { FitText } from "../../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../CoordinateFrameRegistration.schema";
import type { makeRegisteredLandmarksFromInputAndFrame } from "../makeRegisteredLandmarksFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  point: ReturnType<typeof makeRegisteredLandmarksFromInputAndFrame>[number];
};

/** Renders the coordinate pair with authored geometry. */
export function RegistrationLedgerCoordinatePair({
  input,
  point,
}: Readonly<Props>): ReactNode {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  // Classic coordinate pairs can wrap past the canvas edge.
  const usesClassicWrapping =
    VIDEO_FONT_REGISTRY[data.fontId].source !== "curated";
  return input.showCoordinatePairs ? (
    <g data-coordinate-pair={point.id}>
      <FitText
        text={`○ (${point.x}, ${point.y})`}
        fit={{
          slotId: `landmarks.${point.index}.sourcePair`,
          fieldPath: ["landmarks", point.index],
          skip: usesClassicWrapping,
        }}
        x={40 + point.index * 220}
        y={516}
        width={210}
        fontSize={12}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
      <FitText
        text={`◇ (${point.targetX}, ${point.targetY})`}
        fit={{
          slotId: `landmarks.${point.index}.targetPair`,
          fieldPath: ["landmarks", point.index],
          skip: usesClassicWrapping,
        }}
        x={40 + point.index * 220}
        y={562}
        width={210}
        fontSize={12}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  ) : null;
}
