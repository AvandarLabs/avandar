import { FitText } from "../../primitives/FitText/FitText";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  fit: TextFitHint;
  color?: string;
};

/** One wrapped coordination label at fixed size in the stock data role. */
export function CoordinationLabel({
  color,
  ...rest
}: Readonly<Props>): ReactNode {
  return <FitText {...rest} color={color} normalizeWhitespace breakLongWords />;
}
