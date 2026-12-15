import { makeSelectOptions } from "@avandar/ui";
import { propPasses, removeAtIndex } from "@avandar/utils";
import { useCallback, useMemo } from "react";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { useUniqueRowKeys } from "@/components/VisualizationContainer/VizSettingsForm/useUniqueRowKeys";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { ComboboxItem } from "@mantine/core";

type NumericSeriesFieldsetState<TSeries> = {
  numericFields: readonly QueryResult.ColumnWithId[];
  numericOptions: readonly ComboboxItem[];
  seriesRowKeys: readonly string[];
  updateAt: (idx: number, patch: Partial<TSeries>) => void;
  removeAt: (idx: number) => void;
};

type UseNumericSeriesFieldsetOptions<TSeries> = {
  fields: readonly QueryResult.ColumnWithId[];
  series: readonly TSeries[];
  getIdentity: (item: TSeries) => string;
  onChange: (nextSeriesList: TSeries[]) => void;
};

/** Shared numeric options, row keys, and edit callbacks for series lists. */
export function useNumericSeriesFieldset<TSeries>(
  params: UseNumericSeriesFieldsetOptions<TSeries>,
): NumericSeriesFieldsetState<TSeries> {
  const { fields, series, getIdentity, onChange } = params;
  const numericFields = useMemo(() => {
    return fields.filter(propPasses("dataType", AvaDataType.isNumeric));
  }, [fields]);
  const numericOptions = useMemo(() => {
    return makeSelectOptions(numericFields, {
      valueKey: "id",
      labelKey: "name",
    });
  }, [numericFields]);
  const updateAt = useCallback(
    (idx: number, patch: Partial<TSeries>) => {
      onChange(
        series.map((item, i) => {
          return i === idx ? { ...item, ...patch } : item;
        }),
      );
    },
    [series, onChange],
  );
  const removeAt = useCallback(
    (idx: number) => {
      onChange(removeAtIndex(series, idx));
    },
    [series, onChange],
  );
  const seriesRowKeys = useUniqueRowKeys(
    useMemo(() => {
      return series.map(getIdentity);
    }, [series, getIdentity]),
  );

  return { numericFields, numericOptions, seriesRowKeys, updateAt, removeAt };
}
