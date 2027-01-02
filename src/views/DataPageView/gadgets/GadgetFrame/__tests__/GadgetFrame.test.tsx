import { beforeEach, describe, expect, it, vi } from "vitest";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { render, screen } from "@/test-utils";
import { GadgetFrame } from "../GadgetFrame";
import { GadgetTitleLine } from "../GadgetTitleLine";
import type {
  GadgetDataSource,
  GadgetLoad,
} from "../../GadgetDataSource.types";

const mock = vi.hoisted(() => {
  return {
    load: undefined as GadgetLoad | undefined,
    isLoading: false,
    calls: vi.fn(),
  };
});
vi.mock(
  "@/views/DataPageView/gadgets/data/useGadgetResult/useGadgetResult",
  () => {
    return {
      useGadgetResult: () => {
        return {
          load: mock.load,
          isLoading: mock.isLoading,
          retry: vi.fn(),
        };
      },
    };
  },
);
vi.mock("@/views/DataPageView/gadgets/GadgetViews/GadgetViews", () => {
  return {
    GadgetViews: {
      get: (kind: string) => {
        return kind === "number"
          ? {
              label: { id: "Number" },
              drawing: {
                type: "data",
                renderWidget: () => {
                  mock.calls();
                  return <div data-testid="drawing" />;
                },
                renderSettings: () => {
                  return null;
                },
              },
            }
          : undefined;
      },
    },
  };
});
const data = {
  key: "test",
  load: vi.fn(),
  getFields: vi.fn(),
  getFieldValues: vi.fn(),
  getMapSource: vi.fn(),
} satisfies GadgetDataSource;
const block = {
  id: "b",
  type: "gadget",
  kind: "number",
  name: "Cases by county",
  settings: { query: { sql: "SELECT secret" } },
} as const;
beforeEach(() => {
  mock.load = undefined;
  mock.isLoading = false;
  mock.calls.mockClear();
});
it.each([false, true])(
  "renders a static gadget title outside prose paragraph styling (number: %s)",
  (isNumber) => {
    render(
      <GadgetTitleLine title="By month" mode="read" isNumber={isNumber} />,
    );
    const title = screen.getByText("By month");
    expect(title.tagName).toBe("SPAN");
    expect(title.matches("p, blockquote, [data-heading]")).toBe(false);
  },
);
describe.each(["edit", "read"] as const)("%s mode", (mode) => {
  it("shows loading without a drawing", () => {
    mock.isLoading = true;
    render(
      <GadgetFrame
        block={block}
        data={data}
        scope={BlockFilterScope.empty}
        mode={mode}
      />,
    );
    expect(screen.queryByTestId("drawing")).toBeNull();
  });
  it("shows an empty result", () => {
    mock.load = { status: "empty" };
    render(
      <GadgetFrame
        block={block}
        data={data}
        scope={BlockFilterScope.empty}
        mode={mode}
      />,
    );
    expect(screen.getByText("No rows to show.")).toBeTruthy();
  });
  it("draws the result in a named region", () => {
    mock.load = { status: "ready", result: { type: "map" } };
    render(
      <GadgetFrame
        block={block}
        data={data}
        scope={BlockFilterScope.empty}
        mode={mode}
      />,
    );
    expect(
      screen.getByRole("region", { name: "Cases by county" }),
    ).toContainElement(screen.getByTestId("drawing"));
  });
  it("keeps the drawing busy while refreshing", () => {
    mock.load = { status: "ready", result: { type: "map" } };
    mock.isLoading = true;
    render(
      <GadgetFrame
        block={block}
        data={data}
        scope={BlockFilterScope.empty}
        mode={mode}
      />,
    );
    expect(
      screen.getByRole("region", { name: "Cases by county" }),
    ).toHaveAttribute("aria-busy", "true");
    expect(screen.getByTestId("drawing")).toBeTruthy();
  });
  it.each(["deleted", "restricted", "failed"] as const)(
    "shows the %s state",
    (reason) => {
      mock.load = { status: "unavailable", reason };
      render(
        <GadgetFrame
          block={block}
          data={data}
          scope={BlockFilterScope.empty}
          mode={mode}
        />,
      );
      expect(
        screen.getByText(
          reason === "failed"
            ? "This couldn't load."
            : mode === "read"
              ? "Not available"
              : reason === "deleted"
                ? "The data behind this was deleted."
                : "You don't have access to this data. Ask its owner to share it with you.",
        ),
      ).toBeTruthy();
      expect(document.body.textContent).not.toContain("SELECT secret");
      if (mode === "read" && reason !== "failed") {
        expect(document.body.textContent).not.toContain("Cases by county");
      }
    },
  );
});

it.each([
  { state: "ready", load: { status: "ready", result: { type: "map" } } },
  { state: "empty", load: { status: "empty" } },
  { state: "unavailable", load: { status: "unavailable", reason: "failed" } },
] as const)("lets a number block grow when it is $state", ({ load }) => {
  mock.load = load;
  render(
    <GadgetFrame
      block={block}
      data={data}
      scope={BlockFilterScope.empty}
      mode="edit"
    />,
  );
  expect(screen.getByRole("region")).toHaveAttribute("data-grows");
});

it("lets a number block grow to hold its setup card", () => {
  render(
    <GadgetFrame
      block={{ ...block, settings: { query: { sql: "" } } }}
      data={data}
      scope={BlockFilterScope.empty}
      mode="edit"
    />,
  );
  expect(screen.getByRole("region")).toHaveAttribute("data-grows");
});

it("keeps a number block at its height while it loads", () => {
  mock.isLoading = true;
  render(
    <GadgetFrame
      block={block}
      data={data}
      scope={BlockFilterScope.empty}
      mode="edit"
    />,
  );
  expect(screen.getByRole("region")).not.toHaveAttribute("data-grows");
});

it.each(["edit", "read"] as const)(
  "handles malformed number settings in %s mode",
  (mode) => {
    render(
      <GadgetFrame
        block={{ ...block, settings: {} }}
        data={data}
        scope={BlockFilterScope.empty}
        mode={mode}
      />,
    );
    expect(screen.queryByRole("button", { name: "Edit number" })).toBeNull();
    if (mode === "edit") {
      expect(
        screen.getByText(
          "This part can't be changed here. It's kept as it is.",
        ),
      ).toBeTruthy();
    } else {
      expect(screen.queryByRole("region")).toBeNull();
    }
  },
);
