import { StockRect } from "../../primitives/StockRect";
import { ExtractionRowLabels } from "./ExtractionRowLabels";
import type { Input } from "./PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

type Props = { input: Input; x: number; accent: string };
/** The extracted row carries the unchanged token and its source position. */
export function ExtractionRow({
  input,
  x,
  accent,
}: Readonly<Props>): ReactNode {
  const container = {
    left: x,
    top: 440,
    width: 360,
    height: 105,
    radius: 0,
    stroke: 0.5,
  };
  return (
    <g>
      {" "}
      <StockRect
        data-extracted-row="true"
        data-original-x={input.figure.x}
        data-original-y={input.figure.y}
        x={x}
        y={440}
        width={360}
        height={105}
        fill="none"
        stroke={accent}
      />
      <ExtractionRowLabels {...{ input, x, container }} />
    </g>
  );
}
