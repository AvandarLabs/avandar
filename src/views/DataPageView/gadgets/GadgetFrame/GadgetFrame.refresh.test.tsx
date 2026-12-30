import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@/test-utils";
import { GadgetFrame } from "./GadgetFrame";
import { EMPTY_FILTER_SCOPE } from "./GadgetFrame.constants";
import type { GadgetDataSource } from "../GadgetDataSource.types";
import type { ReactNode } from "react";

vi.mock("@tanstack/react-router", async (original) => {
  return {
    ...(await original<typeof import("@tanstack/react-router")>()),
    getRouteApi: () => {
      return {
        useRouteContext: () => {
          return { user: { id: "actor" } };
        },
      };
    },
  };
});
vi.mock("@/views/DataPageView/gadgets/GadgetViews/GadgetViews", () => {
  return {
    GadgetViews: {
      get: (kind: string) => {
        return kind === "sample"
          ? {
              label: { id: "Sample" },
              drawing: {
                type: "plain",
                Body: () => {
                  return <button>Pressed 0 times</button>;
                },
              },
            }
          : {
              label: { id: "Number" },
              drawing: {
                type: "data",
                renderWidget: () => {
                  return <div data-testid="drawing" />;
                },
                renderSettings: () => {
                  return null;
                },
              },
            };
      },
    },
  };
});
vi.mock("@/views/DataPageView/gadgets/NumberGadget/NumberSetupCard", () => {
  return {
    NumberSetupCard: ({
      onChange,
      onAdded,
    }: {
      onChange: (value: { query: { sql: string } }) => void;
      onAdded: (value: string) => void;
    }) => {
      return (
        <button
          onClick={() => {
            onChange({ query: { sql: "SELECT 1" } });
            onAdded("Number added");
          }}
        >
          Choose number
        </button>
      );
    },
  };
});
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
const block = {
  id: "one",
  type: "gadget",
  kind: "number",
  name: "Cases by county",
  settings: { query: { sql: "SELECT 1" } },
} as const;
it("retains the same drawing while new filters load", async () => {
  const load = vi
    .fn()
    .mockResolvedValueOnce({ status: "ready", result: { type: "map" } })
    .mockImplementation(() => {
      return new Promise(() => {});
    });
  const data = {
    key: "refresh",
    load,
    getFields: vi.fn(),
    getFieldValues: vi.fn(),
    getMapSource: vi.fn(),
  } satisfies GadgetDataSource;
  const view = render(
    <GadgetFrame
      block={block}
      data={data}
      mode="read"
      scope={EMPTY_FILTER_SCOPE}
    />,
    { wrapper },
  );
  const drawing = await screen.findByTestId("drawing");
  const scope = {
    applied: [
      {
        filterId: "f",
        label: "Alpine",
        target: { datasetId: "a", columnName: "county" },
        test: { in: ["Alpine"] },
      },
    ],
    skipped: [],
  };
  view.rerender(
    <GadgetFrame block={block} data={data} mode="read" scope={scope} />,
  );
  expect(screen.getByTestId("drawing")).toBe(drawing);
  expect(
    screen.getByRole("region", { name: "Cases by county" }),
  ).toHaveAttribute("aria-busy", "true");
});
it("draws a plain sample without loading data", () => {
  const load = vi.fn();
  const data = {
    key: "plain",
    load,
    getFields: vi.fn(),
    getFieldValues: vi.fn(),
    getMapSource: vi.fn(),
  } satisfies GadgetDataSource;
  render(
    <GadgetFrame
      block={{
        id: "s",
        type: "gadget",
        kind: "sample",
        name: "Try it",
        settings: {},
      }}
      data={data}
      mode="read"
      scope={EMPTY_FILTER_SCOPE}
    />,
    { wrapper },
  );
  expect(screen.getByRole("button", { name: "Pressed 0 times" })).toBeTruthy();
  expect(screen.getByText("Try it")).toBeTruthy();
  expect(load).not.toHaveBeenCalled();
});

it("does not load an unready block and announces and focuses after setup", async () => {
  const load = vi
    .fn()
    .mockResolvedValue({ status: "ready", result: { type: "map" } });
  const data = {
    key: "setup",
    load,
    getFields: vi.fn(),
    getFieldValues: vi.fn(),
    getMapSource: vi.fn(),
  } satisfies GadgetDataSource;
  function Host() {
    const [settings, setSettings] = useState({ query: { sql: "" } });
    return (
      <GadgetFrame
        block={{ ...block, settings }}
        data={data}
        mode="edit"
        scope={EMPTY_FILTER_SCOPE}
        onChange={(changes) => {
          return setSettings(changes.settings as typeof settings);
        }}
      />
    );
  }
  render(<Host />, { wrapper });
  expect(load).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Choose number" }));
  expect(screen.getByRole("region", { name: "Cases by county" })).toHaveFocus();
  expect(screen.getByText("Number added")).toHaveAttribute(
    "aria-live",
    "polite",
  );
  await screen.findByTestId("drawing");
});
