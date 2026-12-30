/** Exercises a new gadget registered through both production lists. */
import { IconNumber } from "@tabler/icons-react";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { z } from "zod";
import { defineGadgetDescriptor } from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { fireEvent, render, screen } from "@/test-utils";
import { createLiveGadgetDataSource } from "../data/createLiveGadgetDataSource/createLiveGadgetDataSource";
import { defineGadgetView } from "../defineGadgetView/defineGadgetView";
import { GadgetViews } from "../GadgetViews/GadgetViews";
import { GadgetFrame } from "./GadgetFrame";
import { EMPTY_FILTER_SCOPE } from "./GadgetFrame.constants";
import type { Json } from "$/types/database.types";
import type { GadgetLoad } from "../GadgetDataSource.types";
import type { Workspace } from "$/models/Workspace/Workspace";

const mocks = vi.hoisted(() => ({ query: vi.fn(), load: undefined as GadgetLoad | undefined }));
vi.mock("@/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata", () => ({ runStructuredQueryWithMetadata: mocks.query }));
vi.mock("../data/useGadgetResult/useGadgetResult", () => ({ useGadgetResult: () => ({ load: mocks.load, isLoading: false, retry: vi.fn() }) }));
const descriptor = defineGadgetDescriptor({
  kind: "fixture-number",
  settingsSchema: z.object({ query: z.object({ sql: z.string() }) }),
  isReady: ({ query }) => !!query.sql.trim(),
  getSources: () => ({ datasetIds: [], caseTypeIds: [], mapIds: [] }),
  getFilterFields: () => [], getSelectFields: () => [],
  getPublishNeeds: () => ({ type: "data", datasets: [], mapIds: [], caseTypes: [] }),
  toPublished: (settings) => settings,
  getLoadRequest: ({ query }) => ({ type: "rows", sql: query.sql }),
});
const view = defineGadgetView({
  kind: "fixture-number", label: { id: "fixture-number", message: "Fixture number" }, editLabel: { id: "edit-fixture-number", message: "Edit fixture number" },
  icon: IconNumber, defaultSettings: { query: { sql: "" } }, defaultHeight: 120, minHeight: 80,
  Widget: () => <div>Fixture drawing</div>, Settings: () => <div>Fixture settings</div>,
  Setup: () => <div>Fixture setup</div>,
});
const block = { id: "fixture", type: "gadget" as const, kind: "fixture-number", settings: { query: { sql: "" } } };
const source = createLiveGadgetDataSource({ workspaceId: "workspace" as Workspace.Id });
beforeAll(() => {
  (GadgetDescriptors.all as typeof descriptor[]).push(descriptor);
  (GadgetViews.all as typeof view[]).push(view);
});
afterAll(() => {
  (GadgetDescriptors.all as typeof descriptor[]).pop();
  (GadgetViews.all as typeof view[]).pop();
});
it("uses its own setup and toolbar through the registered view", async () => {
  const rendered = render(<GadgetFrame block={block} data={source} scope={EMPTY_FILTER_SCOPE} mode="edit" />);
  expect(screen.getByText("Fixture setup")).toBeTruthy();
  mocks.load = { status: "ready", result: { type: "rows", rows: { id: "result", columns: [], data: [{ x: 1 }], numRows: 1 } } };
  rendered.rerender(<GadgetFrame block={{ ...block, settings: { query: { sql: "SELECT 1" } } }} data={source} scope={EMPTY_FILTER_SCOPE} mode="edit" />);
  fireEvent.click(screen.getByRole("button", { name: "Edit fixture number" }));
  expect(await screen.findByText("Fixture settings")).toBeTruthy();
});
it("loads the registered kind's SQL", async () => {
  mocks.query.mockResolvedValue({ result: { id: "result", columns: [], data: [{ x: 1 }], numRows: 1 } });
  expect((await source.load({ ...block, settings: { query: { sql: "SELECT 1" } } }, [])).status).toBe("ready");
  expect(mocks.query).toHaveBeenCalledTimes(1);
});

it("loads the existing number kind as a control", async () => {
  mocks.query.mockClear();
  expect((await source.load({ ...block, kind: "number", settings: { query: { sql: "SELECT 1" } } }, [])).status).toBe("ready");
  expect(mocks.query).toHaveBeenCalledTimes(1);
});
it("fails unsupported load requests without querying", async () => {
  mocks.query.mockClear();
  const unsupported = { ...descriptor, kind: "unsupported", open: (settings: Json) => {
    const opened = descriptor.open(settings);
    return opened && { ...opened, loadRequest: { type: "unsupported" as const } };
  } };
  (GadgetDescriptors.all as typeof descriptor[]).push(unsupported);
  try {
    expect(await source.load({ ...block, kind: "unsupported", settings: { query: { sql: "SELECT 1" } } }, [])).toEqual({ status: "unavailable", reason: "failed" });
    expect(mocks.query).not.toHaveBeenCalled();
  } finally {
    (GadgetDescriptors.all as typeof descriptor[]).pop();
  }
});
