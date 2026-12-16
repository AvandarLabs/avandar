type Props = { children: ReactNode };
import { Model } from "@avandar/models";
import { expect, it } from "vitest";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { act, renderHook } from "@/test-utils";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { AvaBarChartVizConfig } from "$/models/vizs/AvaBarChartVizConfig/AvaBarChartVizConfig.types";
import type { RenderHookResult } from "@testing-library/react";
import type { ReactNode } from "react";

const _STYLED_BAR_CONFIG: AvaBarChartVizConfig = {
  vizType: "bar",
  xAxisKey: "quarter" as QueryColumn.Id,
  layout: "group",
  withLegend: true,
  series: [
    {
      key: "revenue" as QueryColumn.Id,
      renderAs: "line",
      label: "Revenue trend",
      color: "#123456",
      strokeWidth: 4,
    },
    {
      key: "profit" as QueryColumn.Id,
      renderAs: "bar",
      label: "Profit",
      color: "#654321",
    },
  ],
};

function _createSourceColumn({
  name,
  dataType,
}: {
  name: string;
  dataType: AvaDataType.T;
}): DatasetColumn.T {
  return Model.make("DatasetColumn", {
    id: `dc_${name}` as DatasetColumn.Id,
    name,
    originalName: name,
    dataType,
    columnIdx: 0,
  }) as DatasetColumn.T;
}

function _Wrapper({ children }: Readonly<Props>): ReactNode {
  return (
    <DataExplorerStateManager.Provider>
      {children}
    </DataExplorerStateManager.Provider>
  );
}

function _renderStateManager(): RenderHookResult<
  ReturnType<typeof DataExplorerStateManager.useContext>,
  unknown
> {
  return renderHook(
    () => {
      return DataExplorerStateManager.useContext();
    },
    {
      wrapper: _Wrapper,
    },
  );
}
/**
 * Shared setup for the column identity and source identity test suites of
 * `DataExplorerStateManager`, which exercise column reconstruction and chart
 * edits through the real store. Those two suites are its only users.
 */
export const DataExplorerIdentityTestFixtures = {
  /** Query column used by the data explorer state manager test assertions. */
  QueryColumn,
  /** Act used by the data explorer state manager test assertions. */
  act,
  /** Model used by the data explorer state manager test assertions. */
  Model,
  /** Expect used by the data explorer state manager test assertions. */
  expect,
  /** It used by the data explorer state manager test assertions. */
  it,
  /**
   * Styled bar config used by the data explorer state manager test assertions.
   */
  _STYLED_BAR_CONFIG,
  /** Creates source column. */
  _createSourceColumn,
  /** Renders state manager. */
  _renderStateManager,
};
