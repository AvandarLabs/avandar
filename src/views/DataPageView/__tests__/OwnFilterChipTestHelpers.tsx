import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { WidgetHostLayer } from "@/views/DataPageView/widgets/WidgetHostLayer";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import type { Editor } from "@tiptap/core";
import type { vi } from "vitest";

function _renderWidgetHosts({
  editor,
  widgetHosts,
}: Readonly<{
  editor: Editor;
  widgetHosts: ReturnType<typeof createWidgetHostRegistry>;
}>): void {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <DataPageEditorSessionContext.Provider
        value={{ editor, widgetHosts } as DataPageEditorSession}
      >
        <WidgetHostLayer />
      </DataPageEditorSessionContext.Provider>
    </QueryClientProvider>,
  );
}

/** Makes later calls wait, and returns the way to answer them. */
function _holdFrom<T>(mock: ReturnType<typeof vi.fn>): (answer: T) => void {
  const held = Promise.withResolvers<T>();
  mock.mockReturnValue(held.promise);
  return (answer) => {
    act(() => {
      held.resolve(answer);
    });
  };
}

async function _tick(chip: string, ...values: string[]): Promise<void> {
  fireEvent.click(await screen.findByRole("button", { name: chip }));
  for (const name of values) {
    fireEvent.click(await screen.findByRole("option", { name }));
  }
}

/** What the block's chip reads and is called, also behind its open list. */
function _expectChip(name: string): void {
  const chip = document.querySelector('[data-filter-chip="own"]');
  expect(chip).toHaveAttribute("aria-label", name);
  expect(chip).toHaveTextContent(name);
}

/** Waits for the page to hold the values that were ticked. */
async function _waitForChoice({
  editor,
  values,
}: Readonly<{ editor: Editor; values: readonly string[] }>): Promise<void> {
  await waitFor(() => {
    const [own] = editor.state.doc.lastChild!.attrs.ownFilters;
    expect(own.defaults).toEqual(values);
  });
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
  });
}

/** Renders gadget hosts and drives a block filter in tests. */
export const OwnFilterChipTestHelpers = {
  /** Mounts the gadget hosts for the test editor. */
  renderWidgetHosts: _renderWidgetHosts,

  /** Holds the later calls to a source until the test answers. */
  holdFrom: _holdFrom,

  /** Opens a chip and selects the named values. */
  tick: _tick,

  /** Checks both what a chip reads and its accessible name. */
  expectChip: _expectChip,

  /** Waits for the document to hold the chosen values. */
  waitForChoice: _waitForChoice,
};
