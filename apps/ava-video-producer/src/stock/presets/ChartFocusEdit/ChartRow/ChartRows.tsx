import { useCategoryNames } from "../chartLabels/useCategoryNames";
import { ChartRow } from "./ChartRow";
import type { Input } from "../ChartFocusEdit.schema";
import type { ChartLayout } from "../getChartLayoutFromInput";
import type { ChartScene } from "../getChartSceneFromFrame";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  layout: ChartLayout;
  /** The left edge of every number on this frame, from the top. */
  numberLefts: readonly number[];
  scene: ChartScene;
  accent: string;
};

/** Every category of the chart, in the authored order. */
export function ChartRows({
  input,
  layout,
  numberLefts,
  scene,
  accent,
}: Readonly<Props>): ReactNode {
  const { categories } = input;
  const names = useCategoryNames({ categories, layout });
  return (
    <>
      {categories.map((category, index) => {
        return (
          <ChartRow
            key={category.id}
            category={category}
            index={index}
            input={input}
            row={layout.rows[index]}
            fittedName={names[index]}
            zeroX={layout.plot.left}
            numberX={numberLefts[index]}
            numberSize={layout.numberSize}
            scene={scene}
            accent={accent}
          />
        );
      })}
    </>
  );
}
