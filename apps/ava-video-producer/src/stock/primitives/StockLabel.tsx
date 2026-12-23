import { FitText } from "./FitText/FitText";
import type { TextFitHint } from "../textFit/textFit.types";
import type { FitTextSize } from "./FitText/wrapTextToLines";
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
  anchor?: "start" | "middle" | "end";
};

/**
 * One fixed-size wrapped label in the stock data role. Authored whitespace is
 * a plain space and a word wider than the label breaks at a grapheme.
 */
export function StockLabel({ color, ...rest }: Readonly<Props>): ReactNode {
  return <FitText {...rest} color={color} normalizeWhitespace breakLongWords />;
}
