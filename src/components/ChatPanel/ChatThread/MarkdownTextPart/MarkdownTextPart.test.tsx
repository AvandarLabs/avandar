import {
  AssistantRuntimeProvider,
  MessagePrimitive,
  ThreadPrimitive,
  useLocalRuntime,
} from "@assistant-ui/react";
import { describe, expect, it, vi } from "vitest";
import { AvandarAppProvider } from "@/components/providers/AvandarAppProvider";
import { render, screen } from "@/test-utils";
import {
  ChatSyntaxHighlighterRouter,
  MarkdownTextPart,
} from "./MarkdownTextPart";
import type { ReactNode } from "react";

vi.mock("@/components/sql/sql-helpers/useSqlDisplayCatalog", () => {
  return {
    useSqlDisplayCatalog: () => {
      return { catalog: { datasets: [] }, isReady: true };
    },
  };
});

vi.mock("@/components/ChatPanel/ChatThread/ChatSyntaxHighlighter", () => {
  return {
    ChatSyntaxHighlighter: ({
      language,
      code,
    }: {
      language: string;
      code: string;
    }) => {
      return (
        <div data-testid="prism-fallback" data-lang={language}>
          {code}
        </div>
      );
    },
  };
});

const noopComponents = {
  Pre: ((props: { children?: React.ReactNode }) => {
    return <pre>{props.children}</pre>;
  }) as never,
  Code: ((props: { children?: React.ReactNode }) => {
    return <code>{props.children}</code>;
  }) as never,
};

describe("ChatSyntaxHighlighterRouter", () => {
  it("renders SQL code via AvaSqlBlock (no Prism fallback)", () => {
    render(
      <AvandarAppProvider>
        <ChatSyntaxHighlighterRouter
          language="sql"
          code={`SELECT 1`}
          components={noopComponents}
        />
      </AvandarAppProvider>,
    );
    expect(screen.queryByTestId("prism-fallback")).toBeNull();
    expect(screen.getByText("SELECT 1")).toBeInTheDocument();
  });

  it("renders duckdb fences via AvaSqlBlock", () => {
    render(
      <AvandarAppProvider>
        <ChatSyntaxHighlighterRouter
          language="duckdb"
          code={`SELECT 2`}
          components={noopComponents}
        />
      </AvandarAppProvider>,
    );
    expect(screen.queryByTestId("prism-fallback")).toBeNull();
    expect(screen.getByText("SELECT 2")).toBeInTheDocument();
  });

  it("falls back to Prism for non-SQL languages", () => {
    render(
      <AvandarAppProvider>
        <ChatSyntaxHighlighterRouter
          language="python"
          code={`print('hi')`}
          components={noopComponents}
        />
      </AvandarAppProvider>,
    );
    const fallback = screen.getByTestId("prism-fallback");
    expect(fallback).toBeInTheDocument();
    expect(fallback.getAttribute("data-lang")).toBe("python");
  });
});

const D1 = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";

const THREAD_MESSAGE_COMPONENTS = {
  UserMessage: () => {
    return null;
  },
  AssistantMessage: () => {
    return (
      <MessagePrimitive.Root>
        <MessagePrimitive.Parts components={{ Text: MarkdownTextPart }} />
      </MessagePrimitive.Root>
    );
  },
};

function MarkdownThread({ markdown }: { markdown: string }): ReactNode {
  const runtime = useLocalRuntime(
    {
      run: async () => {
        return { content: [] };
      },
    },
    {
      initialMessages: [{ role: "assistant", content: markdown }],
    },
  );
  return (
    <AvandarAppProvider>
      <AssistantRuntimeProvider runtime={runtime}>
        <ThreadPrimitive.Messages components={THREAD_MESSAGE_COMPONENTS} />
      </AssistantRuntimeProvider>
    </AvandarAppProvider>
  );
}

describe("MarkdownTextPart link protection", () => {
  it("opens only canonical Maps links in a new tab with opener protection", async () => {
    const markdown = [
      `[Open Maps](/north%20team/map?datasetId=${D1})`,
      `[External](https://example.com/acme/map?datasetId=${D1})`,
      `[Protocol Relative](//evil.example/acme/map?datasetId=${D1})`,
      `[Other Route](/acme/dashboards)`,
      `[Malformed](/acme/map?datasetId=not-a-uuid)`,
      `[Extra Param](/acme/map?datasetId=${D1}&extra=1)`,
      `[Javascript](javascript:alert(1))`,
    ].join("\n\n");

    render(<MarkdownThread markdown={markdown} />);

    const mapsLink = await screen.findByRole<HTMLAnchorElement>("link", {
      name: "Open Maps",
    });
    expect(mapsLink).toHaveAttribute(
      "href",
      `/north%20team/map?datasetId=${D1}`,
    );
    expect(mapsLink).toHaveAttribute("target", "_blank");
    expect(mapsLink.relList.contains("noopener")).toBe(true);
    expect(mapsLink.relList.contains("noreferrer")).toBe(true);

    const nonMapsLabels = [
      "External",
      "Protocol Relative",
      "Other Route",
      "Malformed",
      "Extra Param",
    ];
    nonMapsLabels.forEach((label) => {
      const otherLink = screen.getByRole("link", { name: label });
      expect(otherLink).not.toHaveAttribute("target", "_blank");
    });

    const jsLink = screen.queryByRole("link", { name: "Javascript" });
    expect(jsLink?.getAttribute("href") ?? "").not.toMatch(/^javascript:/i);
  });
});
