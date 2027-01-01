// @vitest-environment happy-dom
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { afterEach, expect, it } from "vitest";
import { i18n } from "@/i18n/i18n";
import { BlockActionRunner } from "@/views/DataPageView/editor/BlockActions/BlockActionRunner";
import { BlockActions } from "@/views/DataPageView/editor/BlockActions/BlockActions";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { SpaceHandle } from "@/views/DataPageView/page/BlockHandles/SpaceHandle/SpaceHandle";
import { BlockMenu } from "@/views/DataPageView/page/BlockMenu/BlockMenu";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import type { LayoutPart } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";

const editors: Editor[] = [];
afterEach(() => {
  cleanup();
  editors.splice(0).forEach((editor) => {
    editor.view.dom.parentElement?.remove();
    editor.destroy();
  });
  document.documentElement.dir = "";
});

function _open(parts: LayoutPart[]) {
  const element = document.createElement("div");
  document.body.append(element);
  const interactions = createPageInteractions();
  const editor = new Editor({
    element,
    content: LayoutPages.make(parts).toJSON(),
    extensions: createDataPageExtensions({
      interactions,
      onEnterGadget: () => {
        return false;
      },
      onEnterTitle: () => {},
      widgetHosts: createWidgetHostRegistry(),
    }),
  });
  editors.push(editor);
  const session = { editor, interactions } as DataPageEditorSession;
  const view = render(
    <I18nProvider i18n={i18n}>
      <MantineProvider env="test">
        <DataPageEditorSessionContext.Provider value={session}>
          <BlockMenu />
        </DataPageEditorSessionContext.Provider>
      </MantineProvider>
    </I18nProvider>,
  );
  const select = (id: string) => {
    act(() => {
      editor.commands.setNodeSelection(LayoutPages.find(editor.state.doc, id));
      interactions.openMenu();
    });
  };
  return { editor, interactions, view, select };
}

it("keeps the wide checkbox open and makes each press undoable", async () => {
  const { editor, interactions, view, select } = _open(["#chart"]);
  act(() => {
    const position = LayoutPages.find(editor.state.doc, "#chart");
    editor.view.dispatch(
      editor.state.tr
        .setNodeAttribute(position, "kind", "chart")
        .setNodeAttribute(
          position,
          "settings",
          GadgetViews.get("chart")!.defaultSettings,
        )
        .setDocAttribute("style", {
          ...editor.state.doc.attrs.style,
          width: "narrow",
        })
        .setMeta("addToHistory", false),
    );
  });
  select("#chart");
  const checkbox = await view.findByRole("menuitemcheckbox", {
    name: "Wider than the text",
  });
  expect(checkbox).toHaveAttribute("aria-checked", "false");
  fireEvent.click(checkbox);
  expect(interactions.getSnapshot().isMenuOpen).toBe(true);
  expect(checkbox).toHaveAttribute("aria-checked", "true");
  fireEvent.click(checkbox);
  expect(checkbox).toHaveAttribute("aria-checked", "false");
  act(() => {
    editor.commands.undo();
  });
  expect(
    editor.state.doc.nodeAt(LayoutPages.find(editor.state.doc, "#chart"))?.attrs
      .wide,
  ).toBe(true);
  act(() => {
    editor.commands.undo();
  });
  expect(
    editor.state.doc.nodeAt(LayoutPages.find(editor.state.doc, "#chart"))?.attrs
      .wide,
  ).toBeNull();
});

it.each([
  { direction: "ltr", label: "Move left" },
  { direction: "rtl", label: "Move right" },
])(
  "closes and focuses after a move out of a row in $direction",
  async ({ direction, label }) => {
    document.documentElement.dir = direction;
    const { editor, interactions, view, select } = _open([
      { row: [["A"], ["B"]] },
      "C",
    ]);
    select("B");
    fireEvent.click(await view.findByRole("menuitem", { name: label }));
    expect(LayoutPages.describe(editor.state.doc)).toEqual(["A", "B", "C"]);
    expect(interactions.getSnapshot().isMenuOpen).toBe(false);
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect(LayoutPages.getSelected(editor.state.selection)).toBe("B");
    expect(document.activeElement).toBe(editor.view.dom);
    if (direction === "ltr") {
      fireEvent.keyDown(editor.view.dom, {
        key: "ArrowDown",
        altKey: true,
        shiftKey: true,
      });
      expect(LayoutPages.describe(editor.state.doc)).toEqual(["A", "C", "B"]);
      act(() => {
        editor.commands.undo();
      });
      expect(LayoutPages.describe(editor.state.doc)).toEqual(["A", "B", "C"]);
    }
  },
);

it("keeps the menu open when the repeatable move remains available", async () => {
  const { editor, interactions, view, select } = _open([
    { row: [["A"], ["B"], ["C"]] },
  ]);
  select("C");
  fireEvent.click(await view.findByRole("menuitem", { name: "Move left" }));
  expect(LayoutPages.describe(editor.state.doc)).toEqual([
    { row: [["A"], ["B", "C"]] },
  ]);
  expect(interactions.getSnapshot().isMenuOpen).toBe(true);
  const action = BlockActions.all.find(({ id }) => {
    return id === "moveLeft";
  })!;
  expect(action.getState(BlockActionRunner.getContext(editor.state)!)).toBe(
    "enabled",
  );
  expect(view.container.querySelector("[data-block-menu-open]")).not.toBeNull();
});

it.each([
  { where: "in the menu", isInMenu: true },
  { where: "somewhere else", isInMenu: false },
])(
  "closes for an undo with the focus $where, and the page gets it from the menu",
  async ({ isInMenu }) => {
    const { editor, interactions, view, select } = _open([
      { row: [["A"], ["B"], ["C"]] },
    ]);
    const field = document.body.appendChild(document.createElement("input"));
    select("C");
    fireEvent.click(await view.findByRole("menuitem", { name: "Move left" }));
    const entry = view.getByRole("menuitem", { name: "Move left" });
    const focused = isInMenu ? entry : field;
    focused.focus();

    act(() => {
      editor.commands.undo();
    });

    expect(interactions.getSnapshot().isMenuOpen).toBe(false);
    expect(document.activeElement).toBe(isInMenu ? editor.view.dom : field);
    field.remove();
  },
);

it("closes on escape or a selection change but keeps temporary add lines", () => {
  const { editor, interactions, select } = _open(["Alpha", "Bravo", "Charlie"]);
  select("Charlie");
  fireEvent.keyDown(editor.view.dom, { key: "Escape" });
  expect(interactions.getSnapshot().isMenuOpen).toBe(false);
  expect(LayoutPages.getSelected(editor.state.selection)).toBe("Charlie");
  select("Charlie");
  act(() => {
    editor.commands.setTextSelection(2);
  });
  expect(interactions.getSnapshot().isMenuOpen).toBe(false);
  select("Charlie");
  act(() => {
    AddLine.open(editor.view, LayoutPages.find(editor.state.doc, "Charlie"));
  });
  expect(interactions.getSnapshot().isMenuOpen).toBe(true);
});

it("closes the menu as soon as a grip is pressed", () => {
  const { editor, interactions, select } = _open(["Alpha", "Bravo", "Charlie"]);
  select("Charlie");
  act(() => {
    interactions.pressGrip({
      view: editor.view,
      position: LayoutPages.find(editor.state.doc, "Charlie"),
      event: new PointerEvent("pointerdown", { pointerId: 1, button: 0 }),
    });
  });
  expect(interactions.getSnapshot().isMenuOpen).toBe(false);
  act(() => {
    window.dispatchEvent(new PointerEvent("pointercancel", { pointerId: 1 }));
  });
});

it.each(["column gap", "gadget height"])(
  "closes the menu when a %s resize starts",
  (handle) => {
    const { editor, interactions, select } = _open([{ row: [["#a"], ["#b"]] }]);
    select("#a");
    const target =
      handle === "column gap"
        ? editor.view.dom.querySelectorAll<HTMLElement>(
            '[role="separator"]',
          )[1]!
        : editor.view.dom.querySelector<HTMLElement>('[data-tile-id="#a"]')!
            .lastElementChild!;
    act(() => {
      target.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          pointerId: 3,
          cancelable: true,
        }),
      );
    });
    expect(interactions.getSnapshot().isMenuOpen).toBe(false);
    act(() => {
      window.dispatchEvent(new PointerEvent("pointercancel", { pointerId: 3 }));
    });
  },
);

it("keeps the menu open when a repeatable action becomes disabled", async () => {
  const { editor, interactions, view, select } = _open(["A", "B"]);
  select("B");
  fireEvent.click(await view.findByRole("menuitem", { name: "Move up" }));
  expect(LayoutPages.describe(editor.state.doc)).toEqual(["B", "A"]);
  expect(interactions.getSnapshot().isMenuOpen).toBe(true);
  const action = BlockActions.all.find(({ id }) => {
    return id === "moveUp";
  })!;
  expect(action.getState(BlockActionRunner.getContext(editor.state)!)).toBe(
    "disabled",
  );
});

it("closes the menu when the space handle is pressed", () => {
  const { editor, interactions, select } = _open(["A", "B"]);
  select("B");
  const session = { editor, interactions } as DataPageEditorSession;
  const handle = render(
    <I18nProvider i18n={i18n}>
      <MantineProvider>
        <DataPageEditorSessionContext.Provider value={session}>
          <SpaceHandle
            block={{
              position: LayoutPages.find(editor.state.doc, "B"),
              top: 0,
              inlineStart: 0,
              lineHeight: 26,
              gripWidth: undefined,
              hasBlocksInside: false,
            }}
          />
        </DataPageEditorSessionContext.Provider>
      </MantineProvider>
    </I18nProvider>,
  );
  fireEvent.pointerDown(
    handle.container.querySelector("[data-space-handle]")!,
    { button: 0, pointerId: 8 },
  );
  expect(interactions.getSnapshot().isMenuOpen).toBe(false);
  act(() => {
    window.dispatchEvent(new PointerEvent("pointercancel", { pointerId: 8 }));
  });
});

it("offers no sizes for an item while its area is stacked", async () => {
  const { editor, view, select } = _open([{ canvas: [["#a"]] }, "end"]);
  // The element right around the items is the one a narrow page stacks them in.
  const stack = editor.view.domAtPos(1).node as HTMLElement;
  stack.style.display = "flex";

  select("item-page-0-0");

  expect(
    await view.findByRole("menuitem", { name: "Duplicate" }),
  ).not.toBeNull();
  expect(view.queryByRole("menuitem", { name: "Wider" })).toBeNull();
  expect(view.queryByRole("menuitem", { name: "Taller" })).toBeNull();
});
