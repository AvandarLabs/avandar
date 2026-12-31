import { act, cleanup, renderHook } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { StrictMode } from "react";
import { afterEach, beforeEach, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { useDataPageSaving } from "../useDataPageSaving";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";
import type { ReactNode } from "react";

const editors: Editor[] = [];

/** Happy DOM does not set the browser's isTrusted flag on dispatched events. */
export function dispatchBrowserUnload(): Event {
  const event = Object.assign(new Event("beforeunload", { cancelable: true }), {
    isTrusted: true,
  });
  window.dispatchEvent(event);
  return event;
}

function _setUp(
  options: {
    store?: DataPageStore;
    strict?: boolean;
    isReadOnly?: boolean;
  } = {},
) {
  const save = vi
    .fn<DataPageStore["save"]>()
    .mockResolvedValue({ status: "saved", revision: 5 });
  const saveWhileClosing = vi.fn(() => {
    return true;
  });
  const store = options.store ?? { save, saveWhileClosing, load: vi.fn() };
  const editor = new Editor({
    extensions: [...createDataPageNodes(), DataPageUpkeep],
    content: DataPageEditorAdapter.toEditor(DataPageDocument.makeEmpty()),
  });
  editors.push(editor);
  const hook = renderHook(
    () => {
      return useDataPageSaving({
        editor,
        store,
        revision: 4,
        isReadOnly: options.isReadOnly ?? false,
      });
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => {
        return options.strict ? <StrictMode>{children}</StrictMode> : children;
      },
    },
  );
  const change = () => {
    act(() => {
      editor.commands.insertContent("A sentence");
    });
  };
  return { ...hook, editor, save, saveWhileClosing, change };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  editors.splice(0).forEach((editor) => {
    return editor.destroy();
  });
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Prepares one editor save fixture with isolated fake timers. */
export const setUpSavingTest: typeof _setUp = _setUp;
