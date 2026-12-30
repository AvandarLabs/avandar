import { propEq } from "@avandar/utils";
import { CHART } from "../clusterPlaces.constants";
import type { Input } from "../ClusterEpicurveLink.schema";

/** One column of the chart: a day, or all cases without a known day. */
export type ChartColumn = {
  /** Its day, or null for the unknown ones. An empty ID is a day too. */
  binId: string | null;
  label: string;
  /** Its middle. */
  x: number;
  width: number;
  /** The top of its stack, or the baseline when no case belongs to it. */
  top: number;
};

/** The block of one case. */
export type CaseUnit = { x: number; y: number; width: number; height: number };

/** The chart as it stands from the first frame to the last. */
export type ClusterChart = {
  /** The days in the order they were supplied in, then the unknown ones. */
  columns: ChartColumn[];
  /** The block of each case, in the order of the cases. */
  units: CaseUnit[];
  /** From one block of a stack to the next. */
  unitPitch: number;
};

/** The middle and the width of each column, without its cases. */
function _getColumnSpans(numDays: number): Array<{ x: number; width: number }> {
  const { x, width, unknownGap, leastUnknownWidth } = CHART;
  const free = width - unknownGap;
  const unknownWidth = Math.max(leastUnknownWidth, free / (numDays + 1));
  const pitch = (free - unknownWidth) / numDays;
  return [
    ...Array.from({ length: numDays }, (_, index) => {
      return { x: x + (index + 0.5) * pitch, width: pitch };
    }),
    { x: x + width - unknownWidth / 2, width: unknownWidth },
  ];
}

/**
 * Every case has one block over its own day, or over the unknown ones. Cases
 * of a day are stacked in the order they were supplied in.
 */
export function getChartFromInput(
  input: Readonly<Pick<Input, "cases" | "timeBins" | "copy">>,
): ClusterChart {
  const { cases, timeBins, copy } = input;
  const spans = _getColumnSpans(timeBins.length);
  const names = [...timeBins, { id: null, label: copy.unknown }];
  const getNumCases = (binId: string | null): number => {
    return cases.filter(({ onsetBinId }) => {
      return onsetBinId === binId;
    }).length;
  };
  const tallest = Math.max(
    ...names.map(({ id }) => {
      return getNumCases(id);
    }),
  );
  const { baseline, stackHeight, mostUnitPitch, unitGap } = CHART;
  const unitPitch = Math.min(mostUnitPitch, stackHeight / tallest);
  const columns = names.map(({ id, label }, index) => {
    const top = baseline - getNumCases(id) * unitPitch;
    return { binId: id, label, ...spans[index], top };
  });
  const width = Math.min(CHART.mostUnitWidth, spans[0].width - CHART.columnGap);
  const units = cases.map(({ onsetBinId }, index) => {
    const column = columns.find(({ binId }) => {
      return binId === onsetBinId;
    });
    const rank = cases
      .slice(0, index)
      .filter(propEq("onsetBinId", onsetBinId)).length;
    return {
      x: (column?.x ?? 0) - width / 2,
      y: baseline - (rank + 1) * unitPitch + unitGap / 2,
      width,
      height: unitPitch - unitGap,
    };
  });
  return { columns, units, unitPitch };
}
