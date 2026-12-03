import { FitText } from "../../primitives/FitText/FitText";
import { SketchedShape } from "../../primitives/SketchedShape";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BackoffGeometry } from "./BackoffGeometry";
import type { ReactNode } from "react";

type Props = { label: string; accent: string };

/** The operation's name over the faint timeline its attempts sit on. */
export function OperationHeading({
  label,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <FitText
        text={label}
        {...BackoffGeometry.operation}
        slotContext={useStockWrappedTextSlot("operationLabel")}
        normalizeWhitespace
        breakLongWords
      />
      <SketchedShape
        shape={{ kind: "path", d: "M80 310 H880" }}
        profile={tokens.sketch.shape}
        stroke={accent}
        strokeOpacity={atomic.opacity["24"]}
      />
    </>
  );
}
