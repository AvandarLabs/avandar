import { Fragment } from "react";
import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { ChartText } from "../../graphics-charts/ChartText";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { getCohortLegendGeometry } from "./getCohortLegendGeometry";
import type { Drawing } from "./DotMatrix.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the cohort legend layer for DotMatrix. */
export function CohortLegend(props: Readonly<Props>): ReactNode {
  return (
    <>
      {props.input.showLegend
        ? props.input.groups.map((group, index) => {
            const geometry = getCohortLegendGeometry(index);
            const x = geometry.circleX;
            return (
              <Fragment key={x}>
                <circle
                  cx={x}
                  cy={492}
                  r={geometry.radius}
                  fill={group.selected ? props.accent : props.color.inactive}
                  fillOpacity={group.selected ? undefined : props.alpha.dimmed}
                />
                <ChartText
                  slot={getChartSlot(props.textSlots, `groups.${index}.legend`)}
                  role="caption"
                >
                  {group.value} {group.label}
                </ChartText>
              </Fragment>
            );
          })
        : null}
      <ChartText
        slot={getChartSlot(props.textSlots, "displayCopy.illustrativeCohort")}
        role="pill"
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["dot-matrix"].illustrativeCohort,
          values: { count: props.cohort.cohortTotal },
        })}
      </ChartText>
    </>
  );
}
