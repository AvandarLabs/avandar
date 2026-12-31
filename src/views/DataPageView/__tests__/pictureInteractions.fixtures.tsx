/** Editor and upload queue setup for the picture interaction suites. */
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { EditorContent } from "@tiptap/react";
import { vi } from "vitest";
import { i18n } from "@/i18n/i18n";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { BlockGuards } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { createDataPageNodeViews } from "@/views/DataPageView/editor/nodeViews/createDataPageNodeViews";
import { createSlashMenuExtension } from "@/views/DataPageView/editor/SlashMenu/createSlashMenuExtension";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { PictureFilesExtension } from "@/views/DataPageView/pictures/PictureFilesExtension/PictureFilesExtension";
import { PictureKeys } from "@/views/DataPageView/pictures/PictureKeys/PictureKeys";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { User } from "$/models/User/User";
import type { PictureUploads } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import type { RenderResult } from "@testing-library/react";
import type { JSONContent } from "@tiptap/core";
import type { MockInstance } from "vitest";

type Session = {
  isReadOnly: boolean;
  saving: { getSnapshot: () => { status: string } };
};

type PictureInteractionsFixture = RenderResult & {
  editor: Editor;
  start: MockInstance<PictureUploads["start"]>;
  notifyUploads: () => void;
};

function _observeUploads(uploads: PictureUploads): () => void {
  const listeners = new Set<() => void>();
  const subscribe = uploads.subscribe;
  vi.spyOn(uploads, "subscribe").mockImplementation((listener) => {
    listeners.add(listener);
    const unsubscribe = subscribe(listener);
    return () => {
      listeners.delete(listener);
      unsubscribe();
    };
  });
  return () => {
    listeners.forEach((listener) => {
      listener();
    });
  };
}

/** Opens an editor with mocked picture uploads for the interaction suites. */
export function openPictureInteractions({
  content,
  session,
}: {
  content: JSONContent[];
  session?: Session;
}): PictureInteractionsFixture {
  const editor = new Editor({
    extensions: [
      ...createDataPageNodes(createDataPageNodeViews({} as never)),
      PictureFilesExtension,
      PictureKeys,
      BlockGuards,
      DataPageUpkeep,
      createSlashMenuExtension(),
    ],
    content: { type: "doc", content },
  });
  const storage = editor.storage.pictureFiles;
  storage.dataPageId = "page" as DataPage.Id;
  storage.expectedAccountId = "account" as User.Id;
  const start = vi.spyOn(storage.uploads, "start").mockImplementation(() => {});
  const notifyUploads = _observeUploads(storage.uploads);
  const rendered = render(
    <QueryClientProvider client={new QueryClient()}>
      <MantineProvider>
        <I18nProvider i18n={i18n}>
          <DataPageEditorSessionContext.Provider value={session as never}>
            <EditorContent editor={editor} />
          </DataPageEditorSessionContext.Provider>
        </I18nProvider>
      </MantineProvider>
    </QueryClientProvider>,
  );
  return { editor, start, notifyUploads, ...rendered };
}

/** Supplies a text block beside pictures in the editor interaction suites. */
export const paragraph: JSONContent = {
  type: "paragraph",
  attrs: { id: "text" },
  content: [{ type: "text", text: "Hello" }],
};

/** Supplies a picture block for the editor interaction suites. */
export function image(picture: DataPageDocument.Picture | null): JSONContent {
  return {
    type: "image",
    attrs: { id: "image", picture, alt: "" },
  };
}

/** Selects a local file and completes its mocked upload. */
export function uploadPicture({
  container,
  start,
}: {
  container: HTMLElement;
  start: PictureInteractionsFixture["start"];
}): void {
  fireEvent.change(container.querySelector("input[type=file]")!, {
    target: { files: [new File(["x"], "x.png", { type: "image/png" })] },
  });
  completePictureUpload({ start, fileId: "new.png" });
}

/** Delivers the chosen block picture's latest upload result. */
export function completePictureUpload({
  start,
  fileId,
}: {
  start: PictureInteractionsFixture["start"];
  fileId: string;
}): void {
  act(() => {
    start.mock.calls.at(-1)![0].onStored({ fileId, width: 100, height: 100 });
  });
}

/** Chooses a new file through the filled picture block's editing menu. */
export async function choosePictureReplacement(
  container: HTMLElement,
): Promise<void> {
  fireEvent.click(
    await screen.findByRole("button", { name: /change this picture/i }),
  );
  fireEvent.click(
    await screen.findByRole("button", { name: /choose another picture/i }),
  );
  fireEvent.change(container.querySelector("input[type=file]")!, {
    target: {
      files: [new File(["x"], "replacement.png", { type: "image/png" })],
    },
  });
}
