import { CategoryContextHeading } from "./CategoryContextHeading";
import { CategoryValueLabel } from "./CategoryValueLabel";
import type { Input } from "./ChartFocusEdit.schema";
import type { ReactNode } from "react";

type Props = {
  category: Input["categories"][number];
  index: number;
  input: Input;
  y: number;
  frame: number;
  accent: string;
};
/** Optional values remain numeric data. Focus captions remain authored copy. */
export function CategoryContext({
  category,
  index,
  input,
  y,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const showContextHeading =
    input.treatment !== "direct-labels" && input.focusId === category.id;
  return (
    <g>
      {input.showValueLabels ? (
        <CategoryValueLabel category={category} index={index} y={y} />
      ) : undefined}
      {showContextHeading ? (
        <CategoryContextHeading
          category={category}
          index={index}
          input={input}
          y={y}
          frame={frame}
          accent={accent}
        />
      ) : undefined}
    </g>
  );
}
