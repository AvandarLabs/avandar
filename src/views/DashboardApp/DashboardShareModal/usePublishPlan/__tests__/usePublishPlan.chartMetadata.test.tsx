import { QueryClient } from "@tanstack/react-query";
import { act, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import * as queryReads from "$/models/DataPage/publishing/getQueryReads/getQueryReads";
import * as planner from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { fireEvent, screen } from "@/test-utils";
import {
  mockMapReads,
  DATASET_ID,
  MISSING_DATASET_ID,
  readDatasets,
  readColumns,
  publish,
  unpublish,
  DATASET,
  COLUMNS,
  CUSTOM,
  makeDashboard,
  renderPlan,
  renderShareDialog,
} from "./usePublishPlanTestHelpers";

describe("usePublishPlan", () => {
  it("reuses the default plan while publish settings change", async () => {
    const spy = vi.spyOn(planner, "planPublishDatasets");
    const options = {
      dashboard: makeDashboard(true),
      targetVisibility: "workspace" as const,
      settings: CUSTOM,
      savedSettings: CUSTOM,
    };
    const { result, rerender } = renderPlan(options);
    await waitFor(() => {
      return expect(result.current.plan).toBeDefined();
    });
    spy.mockClear();
    rerender({ ...options, settings: { ...CUSTOM } });
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it("keeps parsed chart reads when the preview rerenders", async () => {
    const spy = vi.spyOn(queryReads, "getQueryReads");
    const planSpy = vi.spyOn(planner, "planPublishDatasets");
    const options = {
      dashboard: makeDashboard(true),
      targetVisibility: "workspace" as const,
      settings: CUSTOM,
      savedSettings: CUSTOM,
    };
    const { result, rerender } = renderPlan(options);
    await waitFor(() => {
      return expect(result.current.plan).toBeDefined();
    });
    const firstPlan = result.current.plan;
    spy.mockClear();
    planSpy.mockClear();
    rerender(options);
    expect(spy).not.toHaveBeenCalled();
    expect(planSpy).not.toHaveBeenCalled();
    expect(result.current.plan).toBe(firstPlan);
    spy.mockRestore();
    planSpy.mockRestore();
  });

  it("keeps unpublishing available when a chart query cannot be checked", async () => {
    const dashboard = makeDashboard(true);
    renderShareDialog({
      dashboard: {
        ...dashboard,
        config: {
          content: [
            {
              type: "DataViz",
              props: {
                id: "dynamic",
                nlQuery: {
                  rawSql: "SELECT * FROM query_table(dataset_name)",
                  prompt: "Dynamic chart",
                },
              },
            },
          ],
        },
      },
    });
    expect(
      await screen.findByText(/query in Dynamic chart can't be checked/u),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Update & republish" }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Advanced options" }));
    fireEvent.click(screen.getByRole("button", { name: "Private audience" }));
    fireEvent.click(screen.getByRole("button", { name: "Unpublish" }));
    await waitFor(() => {
      return expect(unpublish).toHaveBeenCalledTimes(1);
    });
  });

  it("marks chart columns in a custom selection using the default data scope", async () => {
    const { result } = renderPlan({
      dashboard: makeDashboard(true),
      targetVisibility: "workspace",
    });

    await waitFor(() => {
      return expect(result.current.sliceDatasets).toMatchObject([
        { name: "Cases", queriedColumns: ["county"], treatAsAllColumns: false },
      ]);
    });
    expect(result.current.plan?.datasets[0]?.columns).toEqual(["cases"]);
  });

  it("offers a retry for chart metadata and plans the warning after the retry succeeds", async () => {
    readColumns.mockRejectedValueOnce(new Error("Metadata unavailable"));
    const { result } = renderPlan({
      dashboard: makeDashboard(true),
      targetVisibility: "workspace",
    });

    await waitFor(() => {
      return expect(result.current.issue).toEqual({ kind: "chart_data" });
    });
    expect(result.current.plan).toBeUndefined();
    act(() => {
      result.current.retry();
    });
    await waitFor(() => {
      return expect(result.current.plan?.warnings).toMatchObject([
        {
          kind: "held_back_columns",
          chartName: "Counties",
          columnNames: ["county"],
        },
      ]);
    });
    expect(result.current.issue).toBeUndefined();
  });

  it("refetches cached datasets and columns when the share dialog opens and keeps publish disabled until both settle", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    queryClient.setQueryData(["datasets", [DATASET_ID]], [DATASET]);
    queryClient.setQueryData(["columns", [DATASET_ID]], COLUMNS);
    const datasets = Promise.withResolvers<void>();
    const columns = Promise.withResolvers<void>();
    readDatasets.mockReturnValueOnce(datasets.promise);
    readColumns.mockReturnValueOnce(columns.promise);
    vi.mocked(mockMapReads).mockResolvedValue([]);

    renderShareDialog({ dashboard: makeDashboard(true), ...{ queryClient } });
    const action = screen.getByRole("button", { name: "Update & republish" });
    expect(readDatasets).toHaveBeenCalledTimes(1);
    expect(readColumns).toHaveBeenCalledTimes(1);
    expect(action).toBeDisabled();

    await act(async () => {
      datasets.resolve();
    });
    expect(action).toBeDisabled();

    await act(async () => {
      columns.resolve();
    });
    await waitFor(() => {
      return expect(action).toBeEnabled();
    });
    expect(
      screen.getByText(/"Counties" uses county from "Cases"/u),
    ).toBeInTheDocument();
    expect(readDatasets).toHaveBeenCalledTimes(1);
    expect(readColumns).toHaveBeenCalledTimes(1);
  });

  it.each(["datasets", "columns"] as const)(
    "waits for chart %s during a background refresh without remounting the editor",
    async (queryName) => {
      vi.mocked(mockMapReads).mockResolvedValue([]);
      const queryClient = renderShareDialog({ dashboard: makeDashboard(true) });
      const action = screen.getByRole("button", { name: "Update & republish" });
      await waitFor(() => {
        return expect(action).toBeEnabled();
      });

      fireEvent.click(screen.getByRole("button", { name: "Advanced options" }));
      fireEvent.click(
        await screen.findByRole("button", { name: "Cases Custom" }),
      );
      const county = await screen.findByRole("checkbox", { name: /^county/u });
      expect(county).not.toBeChecked();
      fireEvent.click(county);
      county.focus();

      const refresh = Promise.withResolvers<void>();
      const readMetadata =
        queryName === "datasets" ? readDatasets : readColumns;
      readMetadata.mockReturnValueOnce(refresh.promise);
      act(() => {
        void queryClient.invalidateQueries({
          queryKey: [queryName, [DATASET_ID]],
        });
      });
      await waitFor(() => {
        expect(readMetadata).toHaveBeenCalledTimes(2);
        expect(action).toBeDisabled();
      });
      expect(screen.getByRole("checkbox", { name: /^county/u })).toBe(county);
      expect(county).toHaveFocus();
      expect(county).toBeChecked();
      fireEvent.click(action);
      expect(publish).not.toHaveBeenCalled();

      await act(async () => {
        refresh.reject(new Error("Metadata refresh unavailable"));
      });
      expect(
        await screen.findByText(
          "We couldn't load the data needed to check what this dashboard will publish.",
        ),
      ).toBeInTheDocument();
      expect(action).toBeDisabled();
      expect(county).toBeChecked();
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      await waitFor(() => {
        return expect(action).toBeEnabled();
      });
      expect(screen.getByRole("checkbox", { name: /^county/u })).toBe(county);
      expect(county).toBeChecked();
      expect(readMetadata).toHaveBeenCalledTimes(3);
    },
  );

  it("names the charts that reference an unavailable dataset as a source", async () => {
    const dashboard = makeDashboard(true);
    renderShareDialog({
      dashboard: {
        ...dashboard,
        config: {
          ...(dashboard.config as Record<string, unknown>),
          content: [
            {
              type: "DataViz",
              props: {
                id: "missing-chart",
                nlQuery: {
                  rawSql: `SELECT county FROM "${MISSING_DATASET_ID}"`,
                  prompt: "County trends",
                },
              },
            },
            {
              type: "DataViz",
              props: {
                id: "other-chart",
                nlQuery: {
                  rawSql: `SELECT '${MISSING_DATASET_ID}' AS label FROM "${DATASET_ID}"`,
                  prompt: "Source labels",
                },
              },
            },
          ],
        },
      },
    });

    expect(
      await screen.findByText(
        "A dataset used by County trends is unavailable. Open each affected chart and choose a dataset you can access.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/A dataset used by .*Source labels/u),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Update & republish" }),
    ).toBeDisabled();
  });

  it.each([true, false])(
    "shows one missing dataset diagnostic per untitled chart (named chart included: %s)",
    async (hasNamedChart) => {
      const dashboard = makeDashboard(true);
      const unavailableQuery = `SELECT county FROM "${MISSING_DATASET_ID}"`;
      renderShareDialog({
        dashboard: {
          ...dashboard,
          config: {
            ...(dashboard.config as Record<string, unknown>),
            content: [
              {
                type: "DataViz",
                props: {
                  id: "counties",
                  nlQuery: { rawSql: unavailableQuery },
                },
              },
              {
                type: "DataViz",
                props: {
                  id: "regions",
                  nlQuery: { rawSql: unavailableQuery, prompt: "  " },
                },
              },
              {
                type: "DataViz",
                props: {
                  id: "source-labels",
                  nlQuery: {
                    rawSql: `SELECT '${MISSING_DATASET_ID}' AS label FROM "${DATASET_ID}"`,
                  },
                },
              },
              ...(hasNamedChart
                ? [
                    {
                      type: "DataViz",
                      props: {
                        id: "county-trends",
                        nlQuery: {
                          rawSql: unavailableQuery,
                          prompt: "County trends",
                        },
                      },
                    },
                  ]
                : []),
            ],
          },
        },
      });

      expect(
        await screen.findAllByText(
          "A dataset used by Untitled chart is unavailable. Open each affected chart and choose a dataset you can access.",
        ),
      ).toHaveLength(2);
      if (hasNamedChart) {
        expect(
          screen.getByText(
            "A dataset used by County trends is unavailable. Open each affected chart and choose a dataset you can access.",
          ),
        ).toBeInTheDocument();
      }
      expect(
        screen.getByRole("button", { name: "Update & republish" }),
      ).toBeDisabled();
    },
  );
});

await vi.hoisted(async () => {
  await import("./usePublishPlanTestHelpers");
});
