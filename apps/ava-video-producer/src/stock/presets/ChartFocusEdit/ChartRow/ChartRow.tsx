import { CategoryBar } from "./CategoryBar";
import { CategoryName } from "./CategoryName";
import { CategoryNumber } from "./CategoryNumber";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ChartFocusEdit.schema";
import type { ChartRowLayout } from "../getChartLayoutFromInput";
import type { ChartScene } from "../getChartSceneFromFrame";
import type { ReactNode } from "react";

type Props = {
  category: Input["categories"][number];
  index: number;
  input: Input;
  row: ChartRowLayout;
  /** The measured name, or undefined when it does not fit. */
  fittedName: StockTextLayout | undefined;
  /** The left end of every bar. */
  zeroX: number;
  /** The left edge of the row's number on this frame. */
  numberX: number;
  numberSize: number;
  scene: ChartScene;
  accent: string;
};

/**
 * One category of the chart: a bar that never changes its length, its name
 * and its number. A bar without focus softens, but its texts never do.
 */
export function ChartRow({
  category,
  index,
  input,
  row,
  fittedName,
  zeroX,
  numberX,
  numberSize,
  scene,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g data-chart-row={category.id}>
      <CategoryBar
        id={category.id}
        x={zeroX}
        row={row}
        soften={category.id === input.focusId ? 0 : scene.soften}
        accent={accent}
      />
      {fittedName ? (
        <CategoryName
          id={category.id}
          fitted={fittedName}
          zeroX={zeroX}
          move={scene.move}
          hasGuide={scene.hasGuide}
        />
      ) : undefined}
      {input.showValueLabels ? (
        <CategoryNumber
          category={category}
          index={index}
          x={numberX}
          centerY={row.centerY}
          size={numberSize}
        />
      ) : undefined}
    </g>
  );
}
