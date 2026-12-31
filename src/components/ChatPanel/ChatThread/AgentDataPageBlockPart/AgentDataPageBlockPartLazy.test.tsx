import { describe, expect, it, vi } from "vitest";
import { AgentDataPageBlock } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlock";
import { AgentDataPageBlockPartLazy } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlockPartLazy";
import { render, screen } from "@/test-utils";
import type { DataMessagePartProps } from "@assistant-ui/react";

const { loadPart } = vi.hoisted(() => {
  let resolve = (): void => {};
  const loaded = new Promise<void>((resolveLoaded) => {
    resolve = resolveLoaded;
  });
  return {
    loadPart: {
      loaded,
      resolve: (): void => {
        resolve();
      },
    },
  };
});

// The real part pulls in the chart stack. The stand-in loads only when the
// test releases it, so the placeholder can be checked first.
vi.mock(
  "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlockPart",
  async () => {
    await loadPart.loaded;
    return {
      AgentDataPageBlockPart: ({ data }: DataMessagePartProps) => {
        return <p>Loaded {(data as { block: { text: string } }).block.text}</p>;
      },
    };
  },
);

const PROPS = {
  type: "data",
  name: AgentDataPageBlock.PART_NAME,
  data: AgentDataPageBlock.create({
    block: { kind: "HeadingBlock", text: "Deaths" },
    candidates: [{ id: "d-1", name: "COVID 2022" }],
  }),
} as DataMessagePartProps;

describe("AgentDataPageBlockPartLazy", () => {
  it("holds the card's place while its code loads, then shows the card", async () => {
    render(<AgentDataPageBlockPartLazy {...PROPS} />);

    expect(
      screen.getByRole("group", { name: "Add to dashboard" }),
    ).toHaveAttribute("aria-busy", "true");
    expect(
      screen.getByTestId("agent-data-page-block-placeholder-body"),
    ).toBeInTheDocument();

    loadPart.resolve();

    expect(await screen.findByText("Loaded Deaths")).toBeVisible();
    expect(
      screen.queryByTestId("agent-data-page-block-placeholder-body"),
    ).not.toBeInTheDocument();
  });

  it("draws nothing for data that is not a card", () => {
    render(
      <AgentDataPageBlockPartLazy
        {...({ data: { nope: true } } as DataMessagePartProps)}
      />,
    );

    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });
});
