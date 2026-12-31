/** Exercises a new gadget registered through both production lists. */
import { IconNumber } from "@tabler/icons-react";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { z } from "zod";
import { defineGadgetDescriptor } from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { fireEvent, render, screen } from "@/test-utils";
import { createLiveGadgetDataSource } from "../data/createLiveGadgetDataSource/createLiveGadgetDataSource";
import { makeGadgetDataRequestFromBlock } from "../data/makeGadgetDataRequestFromBlock";
import { defineGadgetView } from "../defineGadgetView/defineGadgetView";
import { GadgetFrame } from "../GadgetFrame/GadgetFrame";
import { GadgetViews } from "../GadgetViews/GadgetViews";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Json } from "$/types/database.types";
import type { GadgetLoad } from "../GadgetDataSource.types";

const mocks = vi.hoisted(() => {
  return {
    query: vi.fn(),
    load: undefined as GadgetLoad | undefined,
  };
});
vi.mock(
  "@/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata",
  () => {
    return { runStructuredQueryWithMetadata: mocks.query };
  },
);
vi.mock("../data/useGadgetResult/useGadgetResult", () => {
  return {
    useGadgetResult: () => {
      return {
        load: mocks.load,
        isLoading: false,
        retry: vi.fn(),
      };
    },
  };
});
const descriptor = defineGadgetDescriptor({
  kind: "fixture-number",
  settingsSchema: z.object({ query: z.object({ sql: z.string() }) }),
  isReady: ({ query }) => {
    return !!query.sql.trim();
  },
  getSources: () => {
    return { datasetIds: [], caseTypeIds: [], mapIds: [] };
  },
  getFilterFields: () => {
    return [];
  },
  getSelectFields: () => {
    return [];
  },
  getPublishNeeds: () => {
    return {
      type: "data",
      datasets: [],
      mapIds: [],
      caseTypes: [],
    };
  },
  toPublished: (settings) => {
    return settings;
  },
  getLoadRequest: ({ query }) => {
    return { type: "rows", sql: query.sql };
  },
});
const view = defineGadgetView({
  kind: "fixture-number",
  label: { id: "fixture-number", message: "Fixture number" },
  editLabel: { id: "edit-fixture-number", message: "Edit fixture number" },
  icon: IconNumber,
  defaultSettings: { query: { sql: "" } },
  defaultHeight: 120,
  minHeight: 80,
  Widget: () => {
    return <div>Fixture drawing</div>;
  },
  Settings: () => {
    return <div>Fixture settings</div>;
  },
  Setup: () => {
    return <div>Fixture setup</div>;
  },
});
const block = {
  id: "fixture",
  type: "gadget" as const,
  kind: "fixture-number",
  settings: { query: { sql: "" } },
};
const source = createLiveGadgetDataSource({
  workspaceId: "workspace" as Workspace.Id,
});
function _load(
  storedBlock: Parameters<typeof makeGadgetDataRequestFromBlock>[0],
): ReturnType<typeof source.load> {
  return source.load(makeGadgetDataRequestFromBlock(storedBlock), []);
}
beforeAll(() => {
  (GadgetDescriptors.all as Array<typeof descriptor>).push(descriptor);
  (GadgetViews.all as Array<typeof view>).push(view);
});
afterAll(() => {
  (GadgetDescriptors.all as Array<typeof descriptor>).pop();
  (GadgetViews.all as Array<typeof view>).pop();
});
it("uses its own setup and toolbar through the registered view", async () => {
  const rendered = render(
    <GadgetFrame
      block={block}
      data={source}
      scope={BlockFilterScope.empty}
      mode="edit"
      onChange={vi.fn()}
    />,
  );
  expect(screen.getByText("Fixture setup")).toBeTruthy();
  mocks.load = {
    status: "ready",
    result: {
      type: "rows",
      rows: {
        id: "result" as QueryResult.Id,
        columns: [],
        data: [{ x: 1 }],
        numRows: 1,
      },
    },
  };
  rendered.rerender(
    <GadgetFrame
      block={{ ...block, settings: { query: { sql: "SELECT 1" } } }}
      data={source}
      scope={BlockFilterScope.empty}
      mode="edit"
      onChange={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Edit fixture number" }));
  expect(await screen.findByText("Fixture settings")).toBeTruthy();
});
it("loads the registered kind's SQL", async () => {
  mocks.query.mockResolvedValue({
    result: { id: "result", columns: [], data: [{ x: 1 }], numRows: 1 },
  });
  expect(
    (await _load({ ...block, settings: { query: { sql: "SELECT 1" } } }))
      .status,
  ).toBe("ready");
  expect(mocks.query).toHaveBeenCalledTimes(1);
});

it("loads the existing number kind as a control", async () => {
  mocks.query.mockClear();
  expect(
    (
      await _load({
        ...block,
        kind: "number",
        settings: { query: { sql: "SELECT 1" } },
      })
    ).status,
  ).toBe("ready");
  expect(mocks.query).toHaveBeenCalledTimes(1);
});
it("fails unsupported load requests without querying", async () => {
  mocks.query.mockClear();
  const unsupported = {
    ...descriptor,
    kind: "unsupported",
    open: (settings: Json) => {
      const opened = descriptor.open(settings);
      return (
        opened && { ...opened, loadRequest: { type: "unsupported" as const } }
      );
    },
  };
  (GadgetDescriptors.all as Array<typeof descriptor>).push(unsupported);
  try {
    expect(
      await _load({
        ...block,
        kind: "unsupported",
        settings: { query: { sql: "SELECT 1" } },
      }),
    ).toEqual({ status: "unavailable", reason: "failed" });
    expect(mocks.query).not.toHaveBeenCalled();
  } finally {
    (GadgetDescriptors.all as Array<typeof descriptor>).pop();
  }
});
