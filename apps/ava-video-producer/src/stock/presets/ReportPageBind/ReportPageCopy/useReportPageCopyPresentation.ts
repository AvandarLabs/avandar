import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../ReportPageBind.schema.ts";

/** Values needed to derive this visual's layout and appearance. */
type Options = {
  section: Input["sections"][number];
  index: number;
  showPageNumbers: boolean;
  margins: number;
  accent: string;
};

/** One local page-copy label binding with local coordinates and fill. */
type SectionLabelBinding = {
  slotId: string;
  x: number;
  y: number;
  fontSize: FitTextSize;
  color?: string;
};

/** Layout and appearance values returned for the current frame. */
type Presentation = {
  index: Options["index"];
  showPageNumbers: Options["showPageNumbers"];
  margins: Options["margins"];
  accent: Options["accent"];
  labels: SectionLabelBinding[];
};

/**
 * Returns section heading and body slot bindings and page-number flags for
 * `ReportPageCopy`.
 */
export function useReportPageCopyPresentation({
  index,
  showPageNumbers,
  margins,
  accent,
}: Readonly<Options>): Presentation {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const labels: SectionLabelBinding[] = [
    { slotId: `sections.${index}.heading`, x: 20, y: 22, fontSize: 18 },
    {
      slotId: `sections.${index}.body`,
      x: 20,
      y: 54,
      fontSize: 14,
      color: tokens.color.textMuted,
    },
  ];
  return { index, showPageNumbers, margins, accent, labels };
}
