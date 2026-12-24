import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ChartHeadings } from "./ChartHeadings";
import { useFocusName } from "./chartLabels/useFocusName";
import { ChartRows } from "./ChartRow/ChartRows";
import { ChartScale } from "./ChartScale/ChartScale";
import { FocusPointer } from "./FocusPointer";
import {
  getNameBoxFromLayout,
  getNumberBoxesFromLayout,
  getNumberLeftsFromLayout,
} from "./getChartLabelBoxes";
import {
  type ChartLayout,
  getChartLayoutFromInput,
} from "./getChartLayoutFromInput";
import { getChartSceneFromFrame } from "./getChartSceneFromFrame";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ChartFocusEdit.schema";
import type { LabelBox } from "./ChartRule";
import type { ReactNode } from "react";

/** Complete chart props. The shared renderer owns the loop envelope. */
export type Props = GraphicProps & { input: Input };

/** The boxes of every label that the rules of the scale make room for. */
function _getRuleLabels({
  layout,
  lefts,
  focusName,
}: Readonly<{
  layout: ChartLayout;
  /** The left edges of all numbers, or none when they are hidden. */
  lefts: readonly number[];
  focusName: StockTextLayout | undefined;
}>): LabelBox[] {
  return [
    ...(lefts.length > 0 ? getNumberBoxesFromLayout({ layout, lefts }) : []),
    ...(focusName ? [getNameBoxFromLayout(focusName)] : []),
  ];
}

/**
 * Makes a complete chart easier to read, first by moving its labels to the
 * bars and then by softening every bar but one. The bars, their values and
 * the scale stay as they are on every frame.
 */
export function ChartFocusEdit({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const role = tokens.text.graphic.value;
  const layout = getChartLayoutFromInput({ input, role });
  const scene = getChartSceneFromFrame({ frame, input, motion });
  const focusName = useFocusName({ input, layout });
  const lefts = getNumberLeftsFromLayout({ layout, move: scene.move });
  const hasPointer = input.treatment !== "direct-labels" && scene.isRefined;
  return (
    <g data-axis-maximum={input.axisMaximum}>
      <ChartHeadings headings={input.headings} isRefined={scene.isRefined} />
      <ChartScale
        axisMaximum={input.axisMaximum}
        unitLabel={input.unitLabel}
        layout={layout}
        recede={scene.recede}
        labels={_getRuleLabels({
          layout,
          lefts: input.showValueLabels ? lefts : [],
          focusName: hasPointer ? focusName : undefined,
        })}
      />
      {scene.isOpen ? (
        <ChartRows
          input={input}
          layout={layout}
          numberLefts={lefts}
          scene={scene}
          accent={accent}
        />
      ) : undefined}
      {hasPointer ? (
        <FocusPointer input={input} layout={layout} fittedName={focusName} />
      ) : undefined}
    </g>
  );
}
