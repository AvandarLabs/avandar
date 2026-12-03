import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@/test-utils";
import {
  DATASET_RESULT,
  flushComposerRuntime,
  getEditingArea,
  getEditor,
  getSentTexts,
  installProseMirrorGeometryPolyfill,
  pressComposerEnter,
  setComposerParagraph,
  typeInComposer,
} from "./ChatComposerEditor.fixtures";
import { ChatComposerEditorHarness } from "./ChatComposerEditorHarness";
import type {
  ChatModelAdapter,
  ChatModelRunOptions,
} from "@assistant-ui/react";

const mocks = vi.hoisted(() => {
  return { searchGadgets: vi.fn(), run: vi.fn() };
});

vi.mock("@/clients/gadgets/searchGadgets/searchGadgets", () => {
  return { searchGadgets: mocks.searchGadgets };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "33333333-3333-4333-8333-333333333333" };
    },
  };
});

vi.mock(
  "@/components/RichText/Gadget/useGadgetSummaries/useGadgetSummaries",
  () => {
    const unavailable = () => {
      return { status: "unavailable" };
    };
    return {
      useDashboardSummary: unavailable,
      useDashboardTileSummary: unavailable,
      useDatasetSummary: () => {
        return {
          status: "available",
          name: "US deaths",
          facts: [],
          link: { to: "/" },
        };
      },
      useMapSummary: unavailable,
      useConceptSummary: unavailable,
      useIndividualSummary: unavailable,
    };
  },
);

beforeAll(installProseMirrorGeometryPolyfill);

const ADAPTER: ChatModelAdapter = {
  run: (options: ChatModelRunOptions) => {
    return mocks.run(options);
  },
};

beforeEach(() => {
  mocks.searchGadgets.mockReset();
  mocks.run.mockReset();
  mocks.run.mockResolvedValue({ content: [{ type: "text", text: "Done" }] });
});

describe("ChatComposerEditor", () => {
  it("names the editing area for assistive technology", () => {
    render(<ChatComposerEditorHarness adapter={ADAPTER} />);

    const area = getEditingArea();

    expect(area).toHaveAttribute("aria-multiline", "true");
    expect(area).toHaveAttribute("contenteditable", "true");
  });

  it("sends on Enter and clears", async () => {
    render(<ChatComposerEditorHarness adapter={ADAPTER} />);

    typeInComposer("hello");
    pressComposerEnter();

    await waitFor(() => {
      expect(getSentTexts(mocks.run)).toEqual(["hello"]);
    });
    expect(getEditor().isEmpty).toBe(true);
  });

  it("sends from the send button", async () => {
    render(<ChatComposerEditorHarness adapter={ADAPTER} />);

    typeInComposer("hello");
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => {
      expect(getSentTexts(mocks.run)).toEqual(["hello"]);
    });
    expect(getEditor().isEmpty).toBe(true);
  });

  it("adds a line on Shift+Enter without sending", async () => {
    render(<ChatComposerEditorHarness adapter={ADAPTER} />);

    typeInComposer("one");
    pressComposerEnter({ shiftKey: true });
    await flushComposerRuntime();

    expect(mocks.run).not.toHaveBeenCalled();
    expect(JSON.stringify(getEditor().getJSON())).toContain("hardBreak");
  });

  it("keeps a line break in the sent text", async () => {
    render(<ChatComposerEditorHarness adapter={ADAPTER} />);

    setComposerParagraph([
      { type: "text", text: "one" },
      { type: "hardBreak" },
      { type: "text", text: "two" },
    ]);
    pressComposerEnter();

    await waitFor(() => {
      expect(getSentTexts(mocks.run)).toEqual(["one\ntwo"]);
    });
  });

  it("picks the highlighted row on Enter while the menu is open", async () => {
    mocks.searchGadgets.mockResolvedValue([DATASET_RESULT]);
    render(<ChatComposerEditorHarness adapter={ADAPTER} />);

    typeInComposer("@us");
    expect(
      await screen.findByRole("option", { name: /US deaths/ }),
    ).toBeInTheDocument();
    pressComposerEnter();

    await waitFor(() => {
      expect(screen.queryByRole("listbox")).toBeNull();
    });
    await flushComposerRuntime();
    expect(mocks.run).not.toHaveBeenCalled();
    expect(JSON.stringify(getEditor().getJSON())).toContain("gadgetLink");
  });

  it("does not send while the menu is open with nothing to pick", async () => {
    mocks.searchGadgets.mockResolvedValue([]);
    render(<ChatComposerEditorHarness adapter={ADAPTER} />);

    typeInComposer("@zz");
    await waitFor(() => {
      expect(mocks.searchGadgets).toHaveBeenCalled();
    });
    pressComposerEnter();
    await flushComposerRuntime();

    expect(mocks.run).not.toHaveBeenCalled();
    expect(getEditor().getJSON()).toEqual({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "@zz" }] },
      ],
    });
  });

  it("does not send while a turn runs", async () => {
    mocks.run.mockImplementation(({ abortSignal }: ChatModelRunOptions) => {
      return new Promise((resolve) => {
        abortSignal.addEventListener("abort", () => {
          resolve({ content: [] });
        });
      });
    });
    render(<ChatComposerEditorHarness adapter={ADAPTER} />);
    typeInComposer("first");
    pressComposerEnter();
    await waitFor(() => {
      expect(mocks.run).toHaveBeenCalledTimes(1);
    });

    typeInComposer("second");
    pressComposerEnter();
    await flushComposerRuntime();

    expect(mocks.run).toHaveBeenCalledTimes(1);
    expect(getEditor().getText()).toBe("second");
    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
  });

  it("does not send while disabled", async () => {
    render(<ChatComposerEditorHarness adapter={ADAPTER} disabled />);

    typeInComposer("hello");
    pressComposerEnter();
    await flushComposerRuntime();

    expect(mocks.run).not.toHaveBeenCalled();
    expect(getEditingArea()).toHaveAttribute("contenteditable", "false");
    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
  });

  it("does not send an empty or blank message", async () => {
    render(<ChatComposerEditorHarness adapter={ADAPTER} />);

    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
    pressComposerEnter();
    typeInComposer("   ");
    pressComposerEnter();
    await flushComposerRuntime();

    expect(mocks.run).not.toHaveBeenCalled();
  });
});
