import { describe, expect, it, vi } from "vitest";
import { RegenerateErrorBanner } from "@/components/ChatPanel/ChatThread/RegenerateErrorBanner/RegenerateErrorBanner";
import { AvandarAppProvider } from "@/components/providers/AvandarAppProvider";
import { fireEvent, render, screen } from "@/test-utils";

const explorerState = vi.hoisted(() => {
  return {
    lastQueryError: "Cannot safely analyze DuckDB SQL: uninspectable-source",
    rawSql: "select 1",
  };
});
const threadState = vi.hoisted(() => {
  return { isRunning: false };
});
const { appendMock } = vi.hoisted(() => {
  return { appendMock: vi.fn() };
});

vi.mock("@assistant-ui/react", () => {
  return {
    useThread: (selector: (state: typeof threadState) => boolean) => {
      return selector(threadState);
    },
    useAui: () => {
      return {
        thread: () => {
          return { append: appendMock };
        },
      };
    },
  };
});

vi.mock(
  "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager",
  () => {
    return {
      DataExplorerStateManager: {
        useState: () => {
          return explorerState;
        },
        useDispatch: () => {
          return { setLastQueryError: vi.fn() };
        },
      },
    };
  },
);

describe("RegenerateErrorBanner", () => {
  it("explains a failed query in plain language instead of the raw error", () => {
    render(
      <AvandarAppProvider>
        <RegenerateErrorBanner />
      </AvandarAppProvider>,
    );
    expect(
      screen.getByText("Something went wrong with your results"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Avandar couldn't confirm that this query only reads your datasets, so it didn't run it.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/uninspectable-source/)).toBeNull();
  });

  it("disables regeneration while another turn is running", () => {
    threadState.isRunning = true;
    try {
      render(
        <AvandarAppProvider>
          <RegenerateErrorBanner />
        </AvandarAppProvider>,
      );
      expect(
        screen.getByRole("button", { name: "Fix the error" }),
      ).toBeDisabled();
    } finally {
      threadState.isRunning = false;
    }
  });

  it("asks for a fix with a message the chat draws as a record", () => {
    render(
      <AvandarAppProvider>
        <RegenerateErrorBanner />
      </AvandarAppProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Fix the error" }));

    expect(appendMock).toHaveBeenCalledWith({
      role: "user",
      content: [
        {
          type: "text",
          text: "That query failed. Please fix the SQL and try again.",
        },
      ],
      metadata: {
        custom: { actionRecord: { version: 1, kind: "fix-failed-query" } },
      },
    });
  });
});
