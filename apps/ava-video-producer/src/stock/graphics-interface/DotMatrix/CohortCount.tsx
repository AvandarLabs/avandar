import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { ChartText } from "../../graphics-charts/ChartText";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { SketchedShape } from "../../primitives/SketchedShape";
import { COUNT_DIVIDER, FILL_AT } from "./DotMatrix.constants";
import type { Drawing } from "./DotMatrix.types";
import type { ReactNode } from "react";

type Props = Drawing;

function _getSelectedCount(props: Readonly<Props>): number {
  return Math.round(
    props.cohort.dots
      .slice(0, props.cohort.selectedTotal)
      .reduce((total, _, index) => {
        return (
          total +
          props.motion.ramp(props.frame, FILL_AT + index, props.motion.chip)
        );
      }, 0),
  );
}

/** Renders the cohort count layer for DotMatrix. */
export function CohortCount(props: Readonly<Props>): ReactNode {
  const selected = _getSelectedCount(props);
  return (
    <>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${COUNT_DIVIDER.x} ${COUNT_DIVIDER.y} V${COUNT_DIVIDER.bottom}`,
        }}
        profile={props.sketch.shape}
        stroke={props.color.line}
        strokeWidth={props.shapes.stroke(props.stroke.hairline)}
      />
      <ChartText
        slot={{
          ...getChartSlot(props.textSlots, "selectedCount"),
          text: String(selected),
        }}
        role="figure"
        fill={props.accent}
      >
        {selected}
      </ChartText>
      <ChartText
        slot={getChartSlot(props.textSlots, "displayCopy.cohortTotal")}
        role="question"
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["dot-matrix"].cohortTotal,
          values: { count: props.cohort.cohortTotal },
        })}
      </ChartText>
      <ChartText
        slot={getChartSlot(props.textSlots, "cohortLabel")}
        role="note"
      >
        {props.input.cohortLabel}
      </ChartText>
    </>
  );
}
