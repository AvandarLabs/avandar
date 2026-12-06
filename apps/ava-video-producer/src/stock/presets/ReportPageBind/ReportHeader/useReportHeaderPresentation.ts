import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getReportPageGeometryFromInputAndFrame } from "../getReportPageGeometryFromInputAndFrame";
import {
  getReportFitMargins,
  getReportPaperWidth,
} from "../reportPaperGeometry";
import type { FitText } from "../../../primitives/FitText/FitText";
import type { Input } from "../ReportPageBind.schema.ts";
import type { ComponentProps } from "react";

/** Values needed to derive this visual's layout and appearance. */
type Options = { input: Input; frame: number; accent: string };

/** Layout and appearance values returned for the current frame. */
type Presentation = {
  frame: Options["frame"];
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  x: number;
  y: number;
  margins: number;
  labels: Array<ComponentProps<typeof FitText>>;
};

/**
 * Returns report heading text slots, page position, and margins for
 * `ReportHeader`.
 */
export function useReportHeaderPresentation(
  props: Readonly<Options>,
): Presentation {
  const { input, frame, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const pose = getReportPageGeometryFromInputAndFrame({
    motion,
    input,
    frame,
    index: 0,
  });
  const { x, y, margins } = pose;
  const labels = _getHeaderLabels({
    input,
    x,
    y,
    accent,
    muted: tokens.color.textMuted,
    fitMargins: getReportFitMargins(pose, tokens.text.graphic.data.fontId),
  });
  return { frame, motion, x, y, margins, labels };
}

type HeaderLabelOptions = Pick<Options, "input" | "accent"> & {
  x: number;
  y: number;
  muted: string;
  fitMargins: number;
};

function _getHeaderLabels(
  options: Readonly<HeaderLabelOptions>,
): Array<ComponentProps<typeof FitText>> {
  const { input, x, y, accent, muted, fitMargins } = options;
  const bounds = {
    x: x - 15.5,
    y: 14.5,
    width: getReportPaperWidth(fitMargins) - 1,
    height: y - 23,
  };
  return [
    {
      text: input.reportTitle,
      fit: { slotId: "reportTitle", fieldPath: ["reportTitle"], bounds },
      x,
      y: 44,
      width: 770,
      fontSize: 24 as const,
      maxLines: 2,
    },
    {
      text: input.byline,
      fit: { slotId: "byline", fieldPath: ["byline"], bounds },
      x,
      y: 106,
      width: 620,
      fontSize: 14 as const,
      maxLines: 1,
      color: muted,
    },
    {
      text: input.formatLabel,
      fit: { slotId: "formatLabel", fieldPath: ["formatLabel"], bounds },
      x: x + 768,
      y: 106,
      width: 220,
      fontSize: 14 as const,
      maxLines: 1,
      anchor: "end",
      color: accent,
    },
  ] satisfies Array<ComponentProps<typeof FitText>>;
}
