import { expect, it, vi } from "vitest";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { fireEvent, render, screen } from "@/test-utils";
import { GadgetFrame } from "../GadgetFrame";
import type { GadgetDataSource } from "../../GadgetDataSource.types";

vi.mock("@/views/DataPageView/gadgets/GadgetViews/GadgetViews", async () => {
  const { SampleGadget } =
    await import("@/views/DataPageView/gadgets/SampleGadget/SampleGadget");
  return {
    GadgetViews: {
      get: () => {
        return {
          label: { id: "Sample" },
          drawing: { type: "plain", Body: SampleGadget },
        };
      },
    },
  };
});
it("preserves the real sample state while its title changes without loading data", () => {
  const load = vi.fn();
  const data = {
    key: "test",
    load,
    getFields: vi.fn(),
    getFieldValues: vi.fn(),
    getMapSource: vi.fn(),
  } satisfies GadgetDataSource;
  const block = {
    type: "gadget",
    id: "s",
    kind: "sample",
    settings: {},
    name: "Try it",
  } as const;
  const view = render(
    <GadgetFrame
      block={block}
      data={data}
      mode="edit"
      onChange={vi.fn()}
      scope={BlockFilterScope.empty}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Pressed 0 times" }));
  view.rerender(
    <GadgetFrame
      block={{ ...block, name: "Changed" }}
      data={data}
      mode="edit"
      onChange={vi.fn()}
      scope={BlockFilterScope.empty}
    />,
  );
  expect(screen.getByRole("button", { name: "Pressed 1 times" })).toBeVisible();
  expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue("Changed");
  expect(load).not.toHaveBeenCalled();
});
