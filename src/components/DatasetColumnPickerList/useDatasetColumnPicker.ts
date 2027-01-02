import { makeSegmentedControlItems } from "@avandar/ui";
import {
  isNonEmptyArray,
  makeBucketRecord,
  objectEntries,
  prop,
  propEq,
  where,
} from "@avandar/utils";
import { usePrevious, useUncontrolled } from "@mantine/hooks";
import { useEffect, useMemo, useRef, useState } from "react";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { useOnBecomesDefined } from "@/lib/hooks/useOnBecomesDefined";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { SegmentedControlItem } from "@avandar/ui";
import type { RefObject } from "react";

/**
 * A dataset paired with the segmented-control items built from its selectable
 * columns, consumed by `DatasetColumnPickerGroups`.
 */
export type DatasetColumnItemGroup = {
  dataset: Dataset.T;
  items: Array<SegmentedControlItem<DatasetColumn.Id>>;
};

/**
 * Selection, scroll-sync refs, and handlers returned by
 * `useDatasetColumnPicker` for `DatasetColumnPickerList`, its table of
 * contents, and its scrollable column groups.
 */
export type DatasetColumnPickerState = {
  datasets: readonly Dataset.T[] | undefined;
  datasetColumnItems: readonly DatasetColumnItemGroup[];
  controlledValue: DatasetColumn.Id;
  setSelectedValue: (nextColumnId: DatasetColumn.Id) => void;
  activeDatasetHeading: Dataset.Id | undefined;
  scrollViewportRef: RefObject<HTMLDivElement | null>;
  datasetHeadingRefs: RefObject<Record<Dataset.Id, HTMLHeadingElement>>;
  onSelectDatasetToc: (datasetId: Dataset.Id) => void;
  onScrollPositionChange: () => void;
};

function _findReplacementColumn({
  prevColumnItems,
  excludeColumns,
  controlledValue,
}: {
  prevColumnItems: readonly DatasetColumnItemGroup[];
  excludeColumns: readonly DatasetColumn.Id[];
  controlledValue: DatasetColumn.Id;
}): DatasetColumn.Id | undefined {
  const remainingColumns = prevColumnItems
    .flatMap(prop("items"))
    .filter((col) => {
      return (
        !excludeColumns.includes(col.value) || col.value === controlledValue
      );
    });
  const currColumnIdx = remainingColumns.findIndex(
    propEq("value", controlledValue),
  );
  const nextIdx =
    currColumnIdx + 1 >= remainingColumns.length
      ? currColumnIdx - 1
      : currColumnIdx + 1;
  return remainingColumns[nextIdx]?.value;
}

function _findClosestHeadingId({
  headingMap,
  topOfScrollArea,
}: {
  headingMap: Record<Dataset.Id, HTMLHeadingElement>;
  topOfScrollArea: number;
}): Dataset.Id | undefined {
  const best = objectEntries(headingMap).reduce<
    { datasetId: Dataset.Id; distance: number } | undefined
  >((closest, [datasetId, node]) => {
    const distance = Math.abs(node.getBoundingClientRect().y - topOfScrollArea);
    if (!closest || distance < closest.distance) {
      return { datasetId, distance };
    }
    return closest;
  }, undefined);
  return best?.datasetId;
}

/** One segmented-control group per dataset, without the excluded columns. */
function _buildDatasetColumnItems({
  datasetsWithColumns,
  excludeColumns,
}: {
  datasetsWithColumns: readonly Dataset.WithColumns[];
  excludeColumns: readonly DatasetColumn.Id[] | undefined;
}): readonly DatasetColumnItemGroup[] {
  return datasetsWithColumns.map((dataset) => {
    const visibleCols = (dataset.columns ?? []).filter((col) => {
      return !excludeColumns?.includes(col.id);
    });
    return {
      dataset,
      items: makeSegmentedControlItems(visibleCols, {
        valueFn: prop("id"),
        labelFn: prop("name"),
      }),
    };
  });
}

function useDatasetColumnGroups({
  datasetIds,
  excludeColumns,
}: {
  datasetIds: readonly Dataset.Id[];
  excludeColumns: readonly DatasetColumn.Id[] | undefined;
}): {
  datasets: readonly Dataset.T[] | undefined;
  datasetsWithColumns: readonly Dataset.WithColumns[];
  datasetColumnItems: readonly DatasetColumnItemGroup[];
} {
  const workspace = useCurrentWorkspace();
  const [datasets] = DatasetClient.useGetAll({
    where: { id: { in: datasetIds }, workspace_id: { eq: workspace.id } },
    useQueryOptions: { enabled: isNonEmptyArray(datasetIds) },
  });
  const [datasetColumns] = DatasetColumnClient.useGetAll({
    ...where("dataset_id", "in", datasets?.map(prop("id")) ?? []),
    useQueryOptions: { enabled: !!datasets },
  });
  const datasetsWithColumns: readonly Dataset.WithColumns[] = useMemo(() => {
    if (!datasets || !datasetColumns) {
      return [];
    }
    const buckets = makeBucketRecord(datasetColumns, {
      keyFn: prop("datasetId"),
    });
    return datasets.map((dataset) => {
      return { ...dataset, columns: buckets[dataset.id]! };
    });
  }, [datasets, datasetColumns]);
  const datasetColumnItems = useMemo(() => {
    return _buildDatasetColumnItems({ datasetsWithColumns, excludeColumns });
  }, [datasetsWithColumns, excludeColumns]);

  return { datasets, datasetsWithColumns, datasetColumnItems };
}

function useAdvanceExcludedSelection({
  excludeColumns,
  controlledValue,
  datasetColumnItems,
  setSelectedValue,
}: {
  excludeColumns: readonly DatasetColumn.Id[] | undefined;
  controlledValue: DatasetColumn.Id;
  datasetColumnItems: readonly DatasetColumnItemGroup[];
  setSelectedValue: (nextColumnId: DatasetColumn.Id) => void;
}): void {
  const prevColumnItems = usePrevious(datasetColumnItems);
  useEffect(
    function selectReplacementColumn() {
      if (excludeColumns?.includes(controlledValue) && prevColumnItems) {
        const nextColumnId = _findReplacementColumn({
          prevColumnItems,
          excludeColumns,
          controlledValue,
        });
        if (nextColumnId) {
          setSelectedValue(nextColumnId);
        }
      }
    },
    [excludeColumns, setSelectedValue, controlledValue, prevColumnItems],
  );
}

type SelectDatasetFromTocParams = {
  datasetId: Dataset.Id;
  scrollViewport: HTMLDivElement | null;
  datasetHeading: HTMLHeadingElement | undefined;
  datasetColumnItems: readonly DatasetColumnItemGroup[];
  setActiveDatasetHeading: (datasetId: Dataset.Id | undefined) => void;
  setSelectedValue: (nextColumnId: DatasetColumn.Id) => void;
};

function _selectDatasetFromToc(params: SelectDatasetFromTocParams): void {
  if (params.scrollViewport && params.datasetHeading) {
    params.scrollViewport.scrollTo({ top: params.datasetHeading.offsetTop });
  }
  params.setActiveDatasetHeading(params.datasetId);
  const group = params.datasetColumnItems.find(
    propEq("dataset.id", params.datasetId),
  );
  if (group && isNonEmptyArray(group.items)) {
    params.setSelectedValue(group.items[0].value);
  }
}

type UseDatasetColumnPickerParams = {
  datasetIds: readonly Dataset.Id[];
  value?: DatasetColumn.Id;
  defaultValue?: DatasetColumn.Id;
  onChange?: (value: DatasetColumn.Id) => void;
  excludeColumns?: readonly DatasetColumn.Id[];
};

type CreatePickerHandlersParams = {
  scrollViewportRef: RefObject<HTMLDivElement | null>;
  datasetHeadingRefs: RefObject<Record<Dataset.Id, HTMLHeadingElement>>;
  datasetColumnItems: readonly DatasetColumnItemGroup[];
  setActiveDatasetHeading: (datasetId: Dataset.Id | undefined) => void;
  setSelectedValue: (nextColumnId: DatasetColumn.Id) => void;
};

function _createPickerHandlers(
  params: CreatePickerHandlersParams,
): Pick<
  DatasetColumnPickerState,
  "onSelectDatasetToc" | "onScrollPositionChange"
> {
  return {
    onSelectDatasetToc: (datasetId: Dataset.Id): void => {
      _selectDatasetFromToc({
        datasetId,
        scrollViewport: params.scrollViewportRef.current,
        datasetHeading: params.datasetHeadingRefs.current[datasetId],
        datasetColumnItems: params.datasetColumnItems,
        setActiveDatasetHeading: params.setActiveDatasetHeading,
        setSelectedValue: params.setSelectedValue,
      });
    },
    onScrollPositionChange: (): void => {
      const top = params.scrollViewportRef.current!.getBoundingClientRect().y;
      params.setActiveDatasetHeading(
        _findClosestHeadingId({
          headingMap: params.datasetHeadingRefs.current,
          topOfScrollArea: top,
        }),
      );
    },
  };
}

/** Manages datasets, column groups, selection, and scroll-sync state. */
export function useDatasetColumnPicker(
  params: UseDatasetColumnPickerParams,
): DatasetColumnPickerState {
  const [controlledValue, setSelectedValue] = useUncontrolled(params);
  const [activeDatasetHeading, setActiveDatasetHeading] = useState<
    Dataset.Id | undefined
  >();
  const scrollViewportRef = useRef<HTMLDivElement>(null);
  const datasetHeadingRefs = useRef<Record<Dataset.Id, HTMLHeadingElement>>({});
  const { datasets, datasetsWithColumns, datasetColumnItems } =
    useDatasetColumnGroups({
      datasetIds: params.datasetIds,
      excludeColumns: params.excludeColumns,
    });

  useOnBecomesDefined(datasetsWithColumns, (dsets) => {
    if (dsets[0]?.columns[0]) {
      setActiveDatasetHeading(dsets[0].id);
      setSelectedValue(dsets[0].columns[0].id);
    }
  });
  useAdvanceExcludedSelection({
    excludeColumns: params.excludeColumns,
    controlledValue,
    datasetColumnItems,
    setSelectedValue,
  });

  return {
    datasets,
    datasetColumnItems,
    controlledValue,
    setSelectedValue,
    activeDatasetHeading,
    scrollViewportRef,
    datasetHeadingRefs,
    ..._createPickerHandlers({
      scrollViewportRef,
      datasetHeadingRefs,
      datasetColumnItems,
      setActiveDatasetHeading,
      setSelectedValue,
    }),
  };
}
