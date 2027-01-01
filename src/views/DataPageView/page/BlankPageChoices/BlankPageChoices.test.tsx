import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { act, fireEvent, render } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { expect, it, vi } from "vitest";
import { i18n } from "@/i18n/i18n";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { BlankPageChoices } from "@/views/DataPageView/page/BlankPageChoices/BlankPageChoices";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { LinkCard } from "@/views/DataPageView/page/TextToolbar/LinkCard";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";

function _mockHeldVersions(): DataPageEditorSession["heldVersions"] {
  return {
    versions: [],
    canCopy: false,
    hold: vi.fn(),
    showTheirs: vi.fn(),
    keepAsCopy: vi.fn(),
    drop: vi.fn(),
  };
}

function setup(isReadOnly = false) {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: createDataPageNodes(),
  });
  const announce = vi.fn();
  const session: DataPageEditorSession = {
    editor,
    isReadOnly,
    titleSelectAllConsumed: { current: false },
    widgetHosts: createWidgetHostRegistry(),
    page: undefined,
    heldVersions: _mockHeldVersions(),
    onOpenCopy: undefined,
    askToDropHeldVersion: vi.fn(),
    isLeaveDialogActive: false,
    interactions: { ...createPageInteractions(), announce },
    saving: {
      status: "saved",
      revision: 0,
      getSnapshot: () => {
        return { status: "saved", revision: 0 };
      },
      saveNow: vi.fn(),
      holdSaves: vi.fn(),
    },
  };
  const view = render(
    <I18nProvider i18n={i18n}>
      <MantineProvider>
        <DataPageEditorSessionContext.Provider value={session}>
          <textarea data-page-title="" />
          <BlankPageChoices />
          <LinkCard href="https://example.org" onChange={() => {}} />
        </DataPageEditorSessionContext.Provider>
      </MantineProvider>
    </I18nProvider>,
  );
  return { editor, announce, view, session };
}

it("offers the five templates in one group with Blank pressed", () => {
  const { editor, view } = setup();
  const group = view.getByRole("group", { name: "Start with" });
  expect(view.getAllByRole("group")).toHaveLength(1);
  expect(
    Array.from(group.querySelectorAll("button")).map((button) => {
      return button.textContent;
    }),
  ).toEqual([
    "BlankJust start typing",
    "DashboardNumbers and charts",
    "Article or blog postMostly words",
    "Year-end wrap-upNumbers and pictures",
    "Donor reportWhat a gift did",
  ]);
  expect(
    view.getByRole("button", { name: /Blank/ }).getAttribute("aria-pressed"),
  ).toBe("true");
  const card = view.getByText("https://example.org").parentElement!;
  expect(card.style.paddingInlineStart).toBeTruthy();
  editor.destroy();
});

it("announces the chosen template and focuses an empty title", () => {
  const { editor, announce, view } = setup();
  fireEvent.click(view.getByRole("button", { name: /Donor report/ }));
  expect(announce).toHaveBeenCalledWith(
    "Donor report added. Fill each spot, and delete what you do not need.",
  );
  expect(document.activeElement).toBe(
    view.container.querySelector("[data-page-title]"),
  );
  editor.destroy();
});

it("does not show choices in a read-only page", () => {
  const { editor, view } = setup(true);
  expect(view.queryByRole("group", { name: "Start with" })).toBeNull();
  editor.destroy();
});

it("does not apply a template after the editor becomes read-only", () => {
  const { editor, view } = setup();
  const before = editor.getJSON();
  editor.setEditable(false);
  fireEvent.click(view.getByRole("button", { name: /Donor report/ }));
  expect(editor.getJSON()).toEqual(before);
  editor.destroy();
});

it("hides after typing and returns after deleting the text", async () => {
  const { editor, view } = setup();
  act(() => {
    editor.commands.insertContent("a");
  });
  expect(view.queryByRole("group", { name: "Start with" })).toBeNull();
  act(() => {
    editor.commands.clearContent();
  });
  expect(view.getByRole("group", { name: "Start with" })).toBeTruthy();
  editor.destroy();
});

it("selects the first dashboard number when the page already has a title", async () => {
  const { NodeSelection } = await import("@tiptap/pm/state");
  const { setDataPageAttribute } =
    await import("@/views/DataPageView/editor/dataPageAttributes");
  const { editor, view } = setup();
  setDataPageAttribute(editor, { name: "header", value: { title: "Title" } });
  fireEvent.click(view.getByRole("button", { name: /Dashboard/ }));
  expect(editor.state.selection).toBeInstanceOf(NodeSelection);
  const selection = editor.state.selection as InstanceType<
    typeof NodeSelection
  >;
  const firstNumber = editor.state.doc.firstChild!.firstChild!.firstChild!;
  expect(selection.node).toBe(firstNumber);
  expect(selection.from).toBe(2);
  editor.destroy();
});

it("does not replace text entered before the chooser has rerendered", () => {
  const { editor, view } = setup();
  const button = view.getByRole("button", { name: /Donor report/ });
  act(() => {
    editor.commands.insertContent("a");
    const before = editor.getJSON();
    fireEvent.click(button);
    expect(editor.getJSON()).toEqual(before);
  });
  editor.destroy();
});

it.each(["stale", "refused"] as const)(
  "does not apply after the saver becomes %s",
  (status) => {
    const { editor, view, session } = setup();
    vi.spyOn(session.saving, "getSnapshot").mockReturnValue({
      status,
      revision: 1,
    });
    const before = editor.getJSON();
    fireEvent.click(view.getByRole("button", { name: /Donor report/ }));
    expect(editor.getJSON()).toEqual(before);
    editor.destroy();
  },
);

it("focuses the title without changing the page when choosing Blank", () => {
  const { editor, view } = setup();
  const before = editor.getJSON();
  fireEvent.click(view.getByRole("button", { name: /Blank/ }));
  expect(editor.getJSON()).toEqual(before);
  expect(document.activeElement).toBe(
    view.container.querySelector("[data-page-title]"),
  );
  editor.destroy();
});

it("places the cursor in the first Donor report spot when the page has a title", async () => {
  const { setDataPageAttribute } =
    await import("@/views/DataPageView/editor/dataPageAttributes");
  const { editor, view } = setup();
  setDataPageAttribute(editor, { name: "header", value: { title: "Title" } });
  fireEvent.click(view.getByRole("button", { name: /Donor report/ }));
  expect(editor.state.selection.from).toBe(1);
  expect(editor.state.selection.$from.parent).toBe(editor.state.doc.firstChild);
  expect(editor.state.selection.$from.parent.attrs.hint).toContain(
    "Thank them",
  );
  editor.destroy();
});
