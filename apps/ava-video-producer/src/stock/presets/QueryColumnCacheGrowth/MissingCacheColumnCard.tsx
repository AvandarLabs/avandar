import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CacheColumnLabel } from "./CacheColumnLabel";
import { COLUMN_WIDTH } from "./getCacheSceneFromFrame";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./QueryColumnCacheGrowth.schema";
import type { ReactNode } from "react";

type Props = {
  column: Input["columns"][number];
  /** Where the column will stand in the grown table. */
  index: number;
  /** Where the column stands in the authored input. */
  columnIndex: number;
  /** Height of the table beside it. */
  height: number;
  gridStroke: number;
  /** The grown table, which the heading already fits. */
  table: TextFitContainer;
};

/** Space between the outline and the lines of the column it stands for. */
const INSET = 5;
const TABLE = { left: 60, top: 260, headerHeight: 74 };

/**
 * An empty column that marks where a missing one will go. It has a heading
 * and no values, and it hides the table's edge as the table grows behind it.
 */
export function MissingCacheColumnCard(props: Readonly<Props>): ReactNode {
  const { column, index, columnIndex, height, gridStroke, table } = props;
  const style = GraphicThemeHooks.useGraphicProps({
    name: "QueryColumnCacheGrowth",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const left = TABLE.left + index * COLUMN_WIDTH;
  const bodyMiddle = TABLE.top + (TABLE.headerHeight + height) / 2;
  return (
    <g data-missing-column={column.id}>
      <SteadyRect
        x={left + INSET}
        y={TABLE.top + INSET}
        width={COLUMN_WIDTH - 2 * INSET}
        height={height - 2 * INSET}
        fill={color.ground}
        stroke={color.highlight}
        strokeDasharray={style.missingDash.join(" ")}
        strokeWidth={scales.stroke(style.missingStrokeWidth)}
      />
      <CacheColumnLabel
        text={column.label}
        {...{ index, columnIndex, gridStroke, table }}
      />
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${left + COLUMN_WIDTH / 2 - 5} ${bodyMiddle} h10 m-5 -5 v10`,
        }}
        profile={sketch.shape}
        stroke={color.highlight}
        strokeWidth={scales.stroke(style.missingStrokeWidth)}
      />
    </g>
  );
}
