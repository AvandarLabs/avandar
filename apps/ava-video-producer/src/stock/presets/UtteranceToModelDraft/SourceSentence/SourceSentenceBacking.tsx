import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = { bounds: StockTextRectangle; background: string };
/** Render the source sentence backing. */
export function SourceSentenceBacking({
  bounds,
  background,
}: Readonly<Props>): ReactNode {
  return <rect data-source-backing="true" {...bounds} fill={background} />;
}
