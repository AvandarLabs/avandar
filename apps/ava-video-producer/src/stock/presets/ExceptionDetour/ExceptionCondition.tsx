import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./ExceptionDetour.schema";
import type { ReactNode } from "react";
/** Inputs for ExceptionCondition. */
type Props = { input: Input; targetY: number };
/** The condition and path label explicitly identify the exceptional branch. */
export function ExceptionCondition({
  input,
  targetY,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <FitText
        fit={{
          slotId: "pathLabels.exception",
          fieldPath: ["pathLabels", "exception"],
        }}
        text={input.pathLabels.exception}
        x={515}
        y={targetY + (input.detourSide === "above" ? -58 : 20)}
        width={240}
        fontSize={16}
        maxLines={3}
        anchor="middle"
        color={tokens.color.highlight}
        breakLongWords
        normalizeWhitespace
      />
      <FitText
        fit={{
          slotId: "exception.condition",
          fieldPath: ["exception", "condition"],
        }}
        text={input.exception.condition}
        x={220}
        y={targetY - 10}
        width={250}
        fontSize={16}
        maxLines={4}
        anchor="middle"
        color={tokens.color.highlight}
        breakLongWords
        normalizeWhitespace
      />
    </>
  );
}
