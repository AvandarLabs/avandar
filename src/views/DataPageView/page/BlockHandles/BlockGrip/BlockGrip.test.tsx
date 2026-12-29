import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { cleanup, render } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { expect, it } from "vitest";
import { i18n } from "@/i18n/i18n";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { BlockGrip } from "@/views/DataPageView/page/BlockHandles/BlockGrip/BlockGrip";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";

it("identifies the grip for the callout itself separately from the text grip", () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: createDataPageNodes(),
    content: {
      type: "doc",
      content: [{ type: "container", content: [{ type: "paragraph" }] }],
    },
  });
  const session = {
    editor,
    interactions: createPageInteractions(),
  } as DataPageEditorSession;
  const view = render(
    <I18nProvider i18n={i18n}>
      <MantineProvider>
        <DataPageEditorSessionContext.Provider value={session}>
          <BlockGrip position={0} />
          <BlockGrip position={1} />
        </DataPageEditorSessionContext.Provider>
      </MantineProvider>
    </I18nProvider>,
  );
  try {
    expect(view.getByRole("button", { name: /callout.*look/i })).toBeDefined();
    expect(
      view.getByRole("button", { name: "Move and options" }),
    ).toBeDefined();
  } finally {
    cleanup();
    editor.destroy();
  }
});

it("identifies a row grip separately from its first block", () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: createDataPageNodes(),
    content: {
      type: "doc",
      content: [
        {
          type: "row",
          content: [
            { type: "column", content: [{ type: "paragraph" }] },
            { type: "column", content: [{ type: "paragraph" }] },
          ],
        },
      ],
    },
  });
  const session = {
    editor,
    interactions: createPageInteractions(),
  } as DataPageEditorSession;
  const view = render(
    <I18nProvider i18n={i18n}>
      <MantineProvider>
        <DataPageEditorSessionContext.Provider value={session}>
          <BlockGrip position={0} />
          <BlockGrip position={2} />
        </DataPageEditorSessionContext.Provider>
      </MantineProvider>
    </I18nProvider>,
  );
  try {
    expect(
      view.getByRole("button", { name: "Move row and options" }),
    ).toBeDefined();
    expect(
      view.getByRole("button", { name: "Move and options" }),
    ).toBeDefined();
  } finally {
    cleanup();
    editor.destroy();
  }
});
