import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BatchFrameShared } from "./BatchFrame/BatchFrameShared/BatchFrameShared";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  batchIndex: number;
  title: string;
  x: number;
  y: number;
  completeAt: number;
  frame: number;
  accent: string;
};

function useBatchTitleFit({
  batchIndex,
  x,
  y,
  completeAt,
  frame,
}: Readonly<Omit<Props, "title" | "accent">>): TextFitHint {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { WIDTH: width, HEIGHT: height, getSealDashOffset } = BatchFrameShared;
  const isCurated =
    VIDEO_FONT_REGISTRY[tokens.text.graphic.data.fontId].source === "curated";
  const offset = getSealDashOffset({ width, completeAt, frame, motion });
  // The lid path spends its first 20 units crossing the left edge.
  const coversTop = offset < width + 20;
  const stroke =
    isCurated && coversTop ? scales.stroke(tokens.stroke.default) / 2 : 0;
  return {
    slotId: `batches.${batchIndex}.label`,
    fieldPath: ["batches", batchIndex, "label"],
    unsupportedGeometry: tokens.sketch.shape.roughness
      ? "rough-shape"
      : undefined,
    container: {
      left: x,
      top: y,
      width,
      height,
      radius: scales.corner(tokens.corner.card),
      stroke,
    },
  };
}

/** Holds the title to its envelope, including the lid as it seals. */
export function BatchTitle({
  batchIndex,
  title,
  x,
  y,
  completeAt,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const fit = useBatchTitleFit({ batchIndex, x, y, completeAt, frame });
  return (
    <FitText
      fit={fit}
      text={title}
      x={x + 15}
      y={y + 22}
      width={330}
      fontSize={14}
      maxLines={2}
      normalizeWhitespace
      breakLongWords
      color={accent}
    />
  );
}
