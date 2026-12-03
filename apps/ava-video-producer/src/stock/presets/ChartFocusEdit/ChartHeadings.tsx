import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ChartHeadingSlots } from "./ChartHeadingSlots/ChartHeadingSlots";
import { RefinementMotion } from "./RefinementMotion";
import type { FitText } from "../../primitives/FitText/FitText";
import type { Input } from "./ChartFocusEdit.schema";
import type { ReactNode, ComponentProps } from "react";

type HeadingSlot = Omit<ComponentProps<typeof FitText>, "x" | "width"> & {
  opacity: number;
};
type Props = { input: Input; frame: number; accent: string };
/** Fitted heading sizes, which `FitText` checks against measured widths. */
const TITLE_FONT_SIZE = 24;
const CAPTION_FONT_SIZE = 14;
/** Authored stage captions change as the presentation is refined. */
export function ChartHeadings(props: Readonly<Props>): ReactNode {
  const { input, frame, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const refinement = RefinementMotion.getRefinementFromFrame({ frame, motion });
  const slots: HeadingSlot[] = [
    {
      slotContext: useStockWrappedTextSlot("headings.title"),
      text: input.headings.title,
      y: 50,
      fontSize: TITLE_FONT_SIZE,
      maxLines: 2,
      opacity: 1,
    },
    {
      slotContext: useStockWrappedTextSlot("headings.before"),
      text: input.headings.before,
      y: 119,
      fontSize: CAPTION_FONT_SIZE,
      maxLines: 1,
      color: tokens.color.textMuted,
      opacity: 1 - refinement,
    },
    {
      slotContext: useStockWrappedTextSlot("headings.after"),
      text: input.treatment === "direct-labels" ? input.headings.after : "",
      y: 119,
      fontSize: CAPTION_FONT_SIZE,
      maxLines: 1,
      color: accent,
      opacity: refinement,
    },
  ];
  return (
    <g>
      <ChartHeadingSlots slots={slots} />
    </g>
  );
}
