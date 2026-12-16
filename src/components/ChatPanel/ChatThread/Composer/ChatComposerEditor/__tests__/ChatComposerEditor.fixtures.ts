import { act, fireEvent, screen } from "@/test-utils";
import type { GadgetSearchResult } from "@/clients/gadgets/searchGadgets/searchGadgets";
import type { ChatModelRunOptions } from "@assistant-ui/react";
import type { Editor, JSONContent } from "@tiptap/core";
import type { Mock } from "vitest";

/** Data placeholder available to chat composer editor tests. */
export const DATA_PLACEHOLDER = "Ask about your data...";

/** Polyfills jsdom DOM geometry APIs that ProseMirror measures on focus. */
export function installProseMirrorGeometryPolyfill(): void {
  const emptyRects = (): DOMRectList => {
    const noRect = (): null => {
      return null;
    };
    return Object.assign([], { item: noRect }) as unknown as DOMRectList;
  };
  Range.prototype.getClientRects ??= emptyRects;
  Range.prototype.getBoundingClientRect ??= () => {
    return new DOMRect(0, 0, 0, 0);
  };
  Element.prototype.getClientRects ??= emptyRects;
}

/** Builds a dataset gadget ref fixture for tests. */
export function buildDatasetRef(index: number): {
  readonly gadgetType: "dataset";
  readonly gadgetId: string;
  readonly subId: null;
} {
  return {
    gadgetType: "dataset",
    gadgetId: `22222222-2222-4222-8222-22222222222${index}`,
    subId: null,
  } as const;
}

/** Dataset ref available to chat composer editor tests. */
export const DATASET_REF = buildDatasetRef(0);

/** Dataset result available to chat composer editor tests. */
export const DATASET_RESULT: GadgetSearchResult = {
  ref: DATASET_REF,
  label: "US deaths",
  subLabel: undefined,
  hasLimitedAudience: false,
};

/** The editing area, which is a combobox while the `@` menu is open. */
export function getEditingArea(): HTMLElement {
  return (
    screen.queryByRole("textbox", { name: "Message" }) ??
    screen.getByRole("combobox", { name: "Message" })
  );
}

/** Reads the TipTap editor instance mounted on the editing area. */
export function getEditor(): Editor {
  const { editor } = getEditingArea() as HTMLElement & { editor?: Editor };
  if (!editor) {
    throw new Error("the editor is not mounted");
  }
  return editor;
}

/** Inserts text into the mounted composer editor. */
export function typeInComposer(text: string): void {
  act(() => {
    getEditor().commands.insertContent(text);
  });
  // The insert command collapses the DOM selection, and jsdom throws on
  // that when no range exists, unlike a real browser.
  window.getSelection()?.selectAllChildren(getEditingArea());
}

/** Replaces the mounted composer document with a single paragraph. */
export function setComposerParagraph(content: JSONContent[]): void {
  act(() => {
    getEditor().commands.setContent({
      type: "doc",
      content: [{ type: "paragraph", content }],
    });
  });
  window.getSelection()?.selectAllChildren(getEditingArea());
}

/** Fires an Enter keydown event on the composer editing area. */
export function pressComposerEnter(options: { shiftKey?: boolean } = {}): void {
  act(() => {
    fireEvent.keyDown(getEditingArea(), { key: "Enter", ...options });
  });
}

/** The text of the last user message each mocked run received. */
export function getSentTexts(runMock: Mock): string[] {
  return runMock.mock.calls.map(([options]) => {
    const { messages } = options as ChatModelRunOptions;
    const lastMessage = messages.at(-1);
    return (lastMessage?.content ?? [])
      .map((part) => {
        return part.type === "text" ? part.text : "";
      })
      .join("");
  });
}

/** Lets the runtime start any run a send queued. */
export async function flushComposerRuntime(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });
}
