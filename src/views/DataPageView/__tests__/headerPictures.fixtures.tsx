import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { vi } from "vitest";
import { i18n } from "@/i18n/i18n";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { BlankPageChoices } from "@/views/DataPageView/page/BlankPageChoices/BlankPageChoices";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { PageHeader } from "@/views/DataPageView/page/PageHeader/PageHeader";
import { PageSetupButton } from "@/views/DataPageView/page/PageSetup/PageSetupButton";
import { PictureFilesExtension } from "@/views/DataPageView/pictures/PictureFilesExtension/PictureFilesExtension";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { PictureFilesStorage } from "@/views/DataPageView/pictures/PictureFilesExtension/PictureFilesExtension";
import type { PictureUploads } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import type { RenderResult } from "@testing-library/react";
import type { MockInstance } from "vitest";

type HeaderPicturesFixture = {
  editor: Editor;
  storage: PictureFilesStorage;
  session: DataPageEditorSession;
  start: MockInstance<PictureUploads["start"]>;
  view: RenderResult;
};

const editors: Editor[] = [];
/** Clears the mounted headers and their editors after a picture test. */
export function cleanupHeaderPicturesFixtures(): void {
  cleanup();
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
}

function _renderHeaderFixture({
  session,
  withChoices,
}: {
  session: DataPageEditorSession;
  withChoices: boolean;
}): RenderResult {
  return render(
    <I18nProvider i18n={i18n}>
      <MantineProvider env="test">
        <QueryClientProvider client={new QueryClient()}>
          <DataPageEditorSessionContext.Provider value={session}>
            <PageSetupButton />
            <main>
              <PageHeader />
              {withChoices ? <BlankPageChoices /> : null}
            </main>
          </DataPageEditorSessionContext.Provider>
        </QueryClientProvider>
      </MantineProvider>
    </I18nProvider>,
  );
}

/** Opens a header with controllable draft picture uploads and save status. */
export function createHeaderPicturesFixture({
  header = { title: "" },
  isReadOnly = false,
  withoutWorkspace = false,
  withChoices = false,
}: {
  header?: Record<string, unknown>;
  isReadOnly?: boolean;
  withoutWorkspace?: boolean;
  withChoices?: boolean;
} = {}): HeaderPicturesFixture {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
    content: {
      type: "doc",
      attrs: { header },
      content: [{ type: "paragraph" }],
    },
  });
  editors.push(editor);
  const storage = editor.storage.pictureFiles;
  storage.dataPageId = withoutWorkspace ? undefined : ("page" as DataPage.Id);
  storage.expectedAccountId = "account" as User.Id;
  const start = vi.spyOn(storage.uploads, "start").mockImplementation(() => {});
  const session = {
    editor,
    isReadOnly,
    interactions: createPageInteractions(),
    saving: {
      getSnapshot: () => {
        return { status: "saved" };
      },
    },
  } as DataPageEditorSession;
  const view = _renderHeaderFixture({ session, withChoices });
  return { editor, storage, session, start, view };
}
