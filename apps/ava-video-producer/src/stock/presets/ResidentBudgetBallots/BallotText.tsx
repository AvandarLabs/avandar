import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitText } from "../../primitives/FitText/FitText";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ComponentProps<typeof FitText>,
  "text" | "x" | "y" | "width" | "fontSize" | "maxLines" | "anchor"
> & {
  /** The theme's line height, or less where the text has little room. */
  lineHeight: number;
  fit: TextFitHint;
};

/** One text of the count, at the line height its place has room for. */
export function BallotText({
  lineHeight,
  fit,
  ...label
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slot = getWrappedSlotFromHint({
    ...label,
    hint: fit,
    item: collector?.item ?? "resident-budget-ballots",
    tokenPath: "text.graphic.data",
    role: { ...tokens.text.graphic.data, lineHeight },
    normalizeWhitespace: true,
    breakLongWords: true,
  });
  return <PaintedFitText fitted={measureSlotForPaint({ collector, slot })} />;
}
