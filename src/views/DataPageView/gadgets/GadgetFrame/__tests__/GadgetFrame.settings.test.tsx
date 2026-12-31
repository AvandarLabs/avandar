import { beforeEach, expect, it, vi } from "vitest";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { fireEvent, render, screen, waitFor } from "@/test-utils";
import { GadgetFrame } from "../GadgetFrame";
import type { GadgetDataSource } from "../../GadgetDataSource.types";

const mock = vi.hoisted(() => {
  return { throws: false, settingsThrows: false, retry: vi.fn() };
});
vi.mock(
  "@/views/DataPageView/gadgets/data/useGadgetResult/useGadgetResult",
  () => {
    return {
      useGadgetResult: () => {
        return {
          load: { status: "ready", result: { type: "map" } },
          isLoading: false,
          retry: mock.retry,
        };
      },
    };
  },
);
vi.mock("@/views/DataPageView/gadgets/GadgetViews/GadgetViews", () => {
  return {
    GadgetViews: {
      get: (kind: string) => {
        return kind === "sample"
          ? { label: { id: "Sample" }, drawing: { type: "plain", Body: Flaky } }
          : {
              label: { id: "Number" },
              drawing: {
                type: "data",
                renderWidget: () => {
                  return <Flaky />;
                },
                renderSettings: () => {
                  if (mock.settingsThrows) {
                    throw new Error("settings failure");
                  }
                  return <div>Settings ready</div>;
                },
              },
            };
      },
    },
  };
});
function Flaky() {
  if (mock.throws) {
    throw new Error("drawing failure");
  }
  return <button>Pressed 0 times</button>;
}
const load = vi.fn();
const data = {
  key: "test",
  load,
  getFields: vi.fn(),
  getFieldValues: vi.fn(),
  getMapSource: vi.fn(),
} satisfies GadgetDataSource;
const block = {
  id: "one",
  type: "gadget",
  kind: "number",
  name: "Saved title",
  settings: { query: { sql: "SELECT 1" } },
} as const;
beforeEach(() => {
  mock.throws = false;
  mock.settingsThrows = false;
  mock.retry.mockClear();
  load.mockClear();
});
it.each(["read", "print"] as const)(
  "shows the saved title in %s and honors hideName",
  (mode) => {
    const view = render(
      <GadgetFrame
        block={block}
        data={data}
        mode={mode}
        scope={BlockFilterScope.empty}
      />,
    );
    expect(screen.getByText("Saved title")).toBeVisible();
    view.rerender(
      <GadgetFrame
        block={{ ...block, hideName: true }}
        data={data}
        mode={mode}
        scope={BlockFilterScope.empty}
      />,
    );
    expect(screen.queryByText("Saved title")).toBeNull();
  },
);
it.each(["number", "sample"] as const)(
  "recovers a throwing %s drawing only after explicit retry",
  (kind) => {
    mock.throws = true;
    const current =
      kind === "sample" ? { ...block, kind, settings: {} } : block;
    const view = render(
      <GadgetFrame
        block={current}
        data={data}
        mode="edit"
        scope={BlockFilterScope.empty}
      />,
    );
    expect(screen.getByText("This couldn't load.")).toBeVisible();
    mock.throws = false;
    view.rerender(
      <GadgetFrame
        block={{ ...current, name: "Renamed" }}
        data={data}
        mode="edit"
        scope={BlockFilterScope.empty}
      />,
    );
    expect(
      screen.queryByRole("button", { name: "Pressed 0 times" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      screen.getByRole("button", { name: "Pressed 0 times" }),
    ).toBeVisible();
    if (kind === "sample") {
      expect(load).not.toHaveBeenCalled();
    } else {
      expect(mock.retry).toHaveBeenCalledTimes(1);
    }
  },
);
it("edits a plain sample title without loading data or offering settings", () => {
  const onChange = vi.fn();
  render(
    <GadgetFrame
      block={{ ...block, kind: "sample", settings: {} }}
      data={data}
      mode="edit"
      scope={BlockFilterScope.empty}
      onChange={onChange}
    />,
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
    target: { value: "New name" },
  });
  expect(onChange).toHaveBeenCalledWith({ name: "New name" }, "name");
  expect(screen.queryByRole("button", { name: /Edit/ })).toBeNull();
  expect(load).not.toHaveBeenCalled();
});

it("contains a settings failure while keeping the drawing available", async () => {
  mock.settingsThrows = true;
  render(
    <GadgetFrame
      block={block}
      data={data}
      mode="edit"
      onChange={vi.fn()}
      scope={BlockFilterScope.empty}
    />,
  );
  expect(screen.getByRole("button", { name: "Pressed 0 times" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Edit block" }));
  await waitFor(() => {
    return expect(screen.getByText("This couldn't load.")).toBeVisible();
  });
  expect(screen.getByRole("button", { name: "Pressed 0 times" })).toBeVisible();
  mock.settingsThrows = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Settings ready")).toBeVisible();
});
