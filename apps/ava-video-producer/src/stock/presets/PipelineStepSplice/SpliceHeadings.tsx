import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./PipelineStepSplice.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
};

/** Paints the checked title and edit label for `PipelineStepSplice`. */
export function SpliceHeadings({ input, frame }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const titleSlot = useStockWrappedTextSlot("title");
  const editSlot = useStockWrappedTextSlot("editLabel");
  return (
    <>
      <FitText
        slotContext={titleSlot}
        text={input.title}
        x={64}
        y={50}
        width={832}
        fontSize={24}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
      <g opacity={motion.reveal(frame, 18)}>
        <FitText
          slotContext={editSlot}
          text={input.editLabel}
          x={480}
          y={132}
          width={784}
          fontSize={14}
          maxLines={1}
          breakLongWords
          normalizeWhitespace
          anchor="middle"
          color={tokens.color.textMuted}
        />
      </g>
    </>
  );
}
