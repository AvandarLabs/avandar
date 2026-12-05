import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { act, render, screen, waitFor } from "@/test-utils";
import {
  buildDatasetRef,
  DATA_PLACEHOLDER,
  DATASET_REF,
  getEditingArea,
  getEditor,
  getSentTexts,
  installProseMirrorGeometryPolyfill,
  pressComposerEnter,
  setComposerParagraph,
} from "./ChatComposerEditor.fixtures";
import { ChatComposerEditorHarness } from "./ChatComposerEditorHarness";
import type {
  ChatModelAdapter,
  ChatModelRunOptions,
} from "@assistant-ui/react";
import type { MutableRefObject } from "react";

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

describe("ChatComposerEditor chips, pasting, and props", () => {
  it("sends a chip as its token", async () => {
    render(<ChatComposerEditorHarness adapter={ADAPTER} />);

    setComposerParagraph([
      { type: "text", text: "Show " },
      { type: "gadgetLink", attrs: DATASET_REF },
      { type: "text", text: " by week" },
    ]);
    expect(
      await screen.findByRole("button", { name: "US deaths" }),
    ).toBeInTheDocument();
    pressComposerEnter();

    await waitFor(() => {
      expect(getSentTexts(mocks.run)).toEqual([
        `Show ${ChatMentionToken.buildToken(DATASET_REF)} by week`,
      ]);
    });
  });

  it("notes when more than five gadgets are mentioned", () => {
    const note = "Only the first 5 mentions are described to the assistant.";
    render(<ChatComposerEditorHarness adapter={ADAPTER} />);

    setComposerParagraph(
      [0, 1, 2, 3, 4].map((index) => {
        return { type: "gadgetLink", attrs: buildDatasetRef(index) };
      }),
    );
    expect(screen.queryByText(note)).toBeNull();

    setComposerParagraph(
      [0, 1, 2, 3, 4, 5].map((index) => {
        return { type: "gadgetLink", attrs: buildDatasetRef(index) };
      }),
    );
    expect(screen.getByText(note)).toBeInTheDocument();
  });

  it("follows a new placeholder", () => {
    const { rerender } = render(
      <ChatComposerEditorHarness
        adapter={ADAPTER}
        placeholder={DATA_PLACEHOLDER}
      />,
    );
    const readPlaceholder = () => {
      return getEditingArea()
        .querySelector("[data-placeholder]")
        ?.getAttribute("data-placeholder");
    };
    expect(readPlaceholder()).toBe(DATA_PLACEHOLDER);

    rerender(
      <ChatComposerEditorHarness
        adapter={ADAPTER}
        placeholder="Ask me to add a chart"
      />,
    );

    expect(readPlaceholder()).toBe("Ask me to add a chart");
  });

  it("hands the editing area to the input ref and shows the actions", () => {
    const inputRef: MutableRefObject<HTMLElement | null> = { current: null };
    render(<ChatComposerEditorHarness adapter={ADAPTER} inputRef={inputRef} />);

    expect(inputRef.current).toBe(getEditingArea());
    expect(screen.getByText("Offline mode")).toBeInTheDocument();
  });

  it("pastes a chip of a type the chat does not offer as its text", () => {
    render(<ChatComposerEditorHarness adapter={ADAPTER} />);
    const caseId = "55555555-5555-4555-8555-555555555555";

    act(() => {
      getEditor().commands.setContent(
        `<p>See <a data-type="gadgetLink" data-gadget-type="individual" ` +
          `data-gadget-id="${caseId}" href="/cases">Case of Amara</a></p>`,
      );
    });

    const json = JSON.stringify(getEditor().getJSON());
    expect(json).not.toContain("gadgetLink");
    expect(getEditor().getText()).toBe("See Case of Amara");
  });

  it("pastes a tile chip whose block id cannot be a token as its text", () => {
    render(<ChatComposerEditorHarness adapter={ADAPTER} />);
    const dashboardId = "66666666-6666-4666-8666-666666666666";

    act(() => {
      getEditor().commands.setContent(
        `<p>See <a data-type="gadgetLink" data-gadget-type="dashboard_tile" ` +
          `data-gadget-id="${dashboardId}" data-sub-id="block 1" ` +
          `href="/d">Visits</a></p>`,
      );
    });

    expect(JSON.stringify(getEditor().getJSON())).not.toContain("gadgetLink");
    expect(getEditor().getText()).toBe("See Visits");
  });

  it("pastes a chip of a chat type as a chip", () => {
    render(<ChatComposerEditorHarness adapter={ADAPTER} />);

    act(() => {
      getEditor().commands.setContent(
        `<p>See <a data-type="gadgetLink" data-gadget-type="dataset" ` +
          `data-gadget-id="${DATASET_REF.gadgetId}" href="/d">US deaths</a></p>`,
      );
    });

    expect(JSON.stringify(getEditor().getJSON())).toContain("gadgetLink");
  });

  it("marks the editing area disabled while input is off", () => {
    const { rerender } = render(
      <ChatComposerEditorHarness adapter={ADAPTER} />,
    );
    expect(getEditingArea()).toHaveAttribute("aria-disabled", "false");

    rerender(<ChatComposerEditorHarness adapter={ADAPTER} disabled />);

    expect(getEditingArea()).toHaveAttribute("aria-disabled", "true");
  });
});
