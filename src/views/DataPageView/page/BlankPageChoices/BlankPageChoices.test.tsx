import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { render } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { expect, it } from "vitest";
import { i18n } from "@/i18n/i18n";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { BlankPageChoices } from "@/views/DataPageView/page/BlankPageChoices/BlankPageChoices";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { LinkCard } from "@/views/DataPageView/page/TextToolbar/LinkCard";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";

it("uses logical inline spacing for starting choices and the link card", () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: createDataPageNodes(),
  });
  const session = { editor } as DataPageEditorSession;
  const view = render(
    <I18nProvider i18n={i18n}>
      <MantineProvider>
        <DataPageEditorSessionContext.Provider value={session}>
          <BlankPageChoices />
          <LinkCard href="https://example.org" onChange={() => {}} />
        </DataPageEditorSessionContext.Provider>
      </MantineProvider>
    </I18nProvider>,
  );
  const group = view.getByRole("group");
  expect(group.style.marginInlineStart).toBeTruthy();
  const card = view.getByText("https://example.org").parentElement!;
  expect(card.style.paddingInlineStart).toBeTruthy();
  editor.destroy();
});
