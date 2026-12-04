import { useAvandar } from "@avandar/plugin-sdk";
import { useMemo, useState } from "react";
import { getDateFromCellValue } from "../../epicurve/getDateFromCellValue/getDateFromCellValue";
import { makeEpicurveFromRows } from "../../epicurve/makeEpicurveFromRows/makeEpicurveFromRows";
import type { EpicurveInterval } from "../../epicurve/getBucketStartFromDate/getBucketStartFromDate";
import type {
  FetchRowsResult,
  PluginVizTransformResult,
} from "@avandar/plugin-sdk";

type CaseEpicurveDataState = Readonly<{
  interval: EpicurveInterval;
  setSelectedInterval: (interval: EpicurveInterval) => void;
  canStackByDistrict: boolean;
  isStackedByDistrict: boolean;
  setIsStacked: (isStacked: boolean) => void;
  epicurve: PluginVizTransformResult;
  datedCaseCount: number;
  undatedCaseCount: number;
  unchartedEarlierCount: number;
}>;

function _hasDistrict(row: FetchRowsResult["rows"][number]): boolean {
  const { district } = row;
  return district !== null && district !== undefined && district !== "";
}

function _hasOnsetDate(row: FetchRowsResult["rows"][number]): boolean {
  return getDateFromCellValue(row.onsetDate) !== undefined;
}

/** The cases the curve's bars add up to, over every series. */
function _getChartedCaseCount(epicurve: PluginVizTransformResult): number {
  return epicurve.rows.reduce((total, row) => {
    return (
      total +
      epicurve.chart.series.reduce((rowTotal, oneSeries) => {
        return rowTotal + Number(row[oneSeries.column]);
      }, 0)
    );
  }, 0);
}

/** Computes bucketed epicurve data, controls state, and omitted-case counts. */
export function useCaseEpicurveData(
  rows: FetchRowsResult["rows"],
  isTruncated: boolean,
): CaseEpicurveDataState {
  const avandar = useAvandar();
  const [interval, setSelectedInterval] = useState<EpicurveInterval>("epiWeek");
  const [isStacked, setIsStacked] = useState(false);
  const canStackByDistrict = useMemo(() => {
    return rows.some(_hasDistrict);
  }, [rows]);
  const isStackedByDistrict = isStacked && canStackByDistrict;
  const datedCaseCount = useMemo(() => {
    return rows.filter(_hasOnsetDate).length;
  }, [rows]);
  const epicurve = useMemo(() => {
    return makeEpicurveFromRows(
      {
        rows,
        columns: [],
        settings: {
          dateColumn: "onsetDate",
          interval,
          stackByColumn: isStackedByDistrict ? "district" : undefined,
        },
        isTruncated,
      },
      { i18n: avandar.i18n, locale: avandar.workspace.locale },
    );
  }, [rows, isTruncated, interval, isStackedByDistrict, avandar]);

  return {
    interval,
    setSelectedInterval,
    canStackByDistrict,
    isStackedByDistrict,
    setIsStacked,
    epicurve,
    datedCaseCount,
    undatedCaseCount: rows.length - datedCaseCount,
    unchartedEarlierCount: datedCaseCount - _getChartedCaseCount(epicurve),
  };
}
