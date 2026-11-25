import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getReportPageGeometryFromInputAndFrame } from "../getReportPageGeometryFromInputAndFrame";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../ReportPageBind.schema.ts";

/** Values needed to derive this visual's layout and appearance. */
type Options = { input: Input; frame: number; accent: string };

/** One header label binding with its animated x-position and optional fill. */
type HeaderLabelBinding = {
  slotId: string;
  x: number;
  fontSize: FitTextSize;
  color?: string;
};

/** Layout and appearance values returned for the current frame. */
type Presentation = {
  frame: Options["frame"];
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  x: number;
  y: number;
  margins: number;
  labels: HeaderLabelBinding[];
};

/**
 * Returns report heading text slot bindings, page position, and margins for
 * `ReportHeader`.
 */
export function useReportHeaderPresentation({
  input,
  frame,
  accent,
}: Readonly<Options>): Presentation {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { x, y, margins } = getReportPageGeometryFromInputAndFrame({
    motion,
    input,
    frame,
    index: 0,
  });
  const labels: HeaderLabelBinding[] = [
    { slotId: "reportTitle", x, fontSize: 24 },
    { slotId: "byline", x, fontSize: 14, color: tokens.color.textMuted },
    { slotId: "formatLabel", x: x + 768, fontSize: 14, color: accent },
  ];
  return { frame, motion, x, y, margins, labels };
}
