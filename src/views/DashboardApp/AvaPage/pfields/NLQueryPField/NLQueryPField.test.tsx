import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@/test-utils";
import { NLQueryPField } from "@/views/DashboardApp/AvaPage/pfields/NLQueryPField/NLQueryPField";
import type { NLQuery } from "@/views/DashboardApp/AvaPage/pfields/NLQueryPField/NLQueryPField";

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "00000000-0000-4000-8000-000000000001" };
    },
  };
});

vi.mock("@/views/DataExplorerApp/QueryForm/useNLPQuery", () => {
  return {
    useNLPQuery: (options: {
      onSuccess: (sql: string, variables: { prompt: string }) => void;
    }) => {
      const generateQuery = (variables: { prompt: string }): void => {
        options.onSuccess("select 2", variables);
      };
      return [generateQuery, false];
    },
  };
});

vi.mock(
  "@/views/DashboardApp/AvaPage/pfields/NLQueryPField/useDashboardManualQueryState/useDashboardManualQueryState",
  () => {
    return {
      useDashboardManualQueryState: () => {
        return { isStructuredQueryInSync: true, sqlSyncWarnings: [] };
      },
    };
  },
);

vi.mock(
  "@/views/DashboardApp/AvaPage/pfields/NLQueryPField/ManualQueryTabPanel",
  () => {
    return {
      ManualQueryTabPanel: () => {
        return null;
      },
    };
  },
);

vi.mock(
  "@/views/DashboardApp/AvaPage/pfields/NLQueryPField/SqlTabPanel",
  () => {
    return {
      SqlTabPanel: () => {
        return null;
      },
    };
  },
);

describe("NLQueryPField", () => {
  it("A chart's settings keep only its current query.", () => {
    const onChange = vi.fn<(value: NLQuery) => void>();
    render(
      <NLQueryPField
        field={{ type: "custom", render: NLQueryPField }}
        id="nlQuery"
        name="nlQuery"
        value={{ prompt: "Cases by week", rawSql: "select 1", generations: [] }}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Generate Query/ }));

    expect(onChange).toHaveBeenLastCalledWith({
      prompt: "Cases by week",
      rawSql: "select 2",
      generations: [],
    });
  });
});
