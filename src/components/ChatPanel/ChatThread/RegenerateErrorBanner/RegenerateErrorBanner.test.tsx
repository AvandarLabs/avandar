import { describe, expect, it, vi } from "vitest";
import { RegenerateErrorBanner } from "@/components/ChatPanel/ChatThread/RegenerateErrorBanner/RegenerateErrorBanner";
import { AvandarAppProvider } from "@/components/providers/AvandarAppProvider";
import { fireEvent, render, screen, waitFor } from "@/test-utils";

const explorerState = vi.hoisted(() => {
  return {
    lastQueryError: "Cannot safely analyze DuckDB SQL: uninspectable-source",
    rawSql: "select 1",
  };
});
const threadState = vi.hoisted(() => {
  return {
    isRunning: false,
    messages: [] as Array<{ role: string; content: string }>,
  };
});
const appendMock = vi.hoisted(() => {
  return vi.fn();
});

vi.mock("@assistant-ui/react", () => {
  return {
    useThread: (selector: (state: typeof threadState) => unknown) => {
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
    expect(screen.getByText("That query failed")).toBeInTheDocument();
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
        screen.getByRole("button", { name: "Regenerate with the error" }),
      ).toBeDisabled();
    } finally {
      threadState.isRunning = false;
    }
  });

  it("asks for a fix in the language of the conversation", async () => {
    threadState.messages = [
      { role: "user", content: "cuantas solicitudes hubo?" },
    ];
    try {
      render(
        <AvandarAppProvider>
          <RegenerateErrorBanner />
        </AvandarAppProvider>,
      );
      const button = screen.getByRole("button", {
        name: "Regenerate with the error",
      });
      await waitFor(() => {
        fireEvent.click(button);
        expect(appendMock).toHaveBeenLastCalledWith({
          role: "user",
          content: [
            {
              type: "text",
              text: "Esa consulta falló. Por favor, corrige el SQL y vuelve a intentarlo.",
            },
          ],
        });
      });
    } finally {
      threadState.messages = [];
    }
  });
});
