// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { closeHistory, undo } from "@tiptap/pm/history";
import { Fragment, Slice } from "@tiptap/pm/model";
import { AllSelection } from "@tiptap/pm/state";
import { afterEach, expect, it, vi } from "vitest";
import * as notifications from "@/utils/notifications/notify";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { BlockGuards } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";

const editors: Editor[] = [];
afterEach(() => {
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

function editorWithGadget(): Editor {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), BlockGuards],
    content: {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "before" }] },
        { type: "gadget", attrs: { id: "map", kind: "map", settings: {} } },
        { type: "paragraph", content: [{ type: "text", text: "after" }] },
      ],
    },
  });
  editors.push(editor);
  editor.view.dispatch(
    editor.state.tr.setSelection(new AllSelection(editor.state.doc)),
  );
  return editor;
}

it("protects a gadget in a selected range from input, deletion, and cut without a clipboard", () => {
  const editor = editorWithGadget();
  const { view } = editor;
  const before = editor.getJSON();
  expect(
    view.someProp("handleTextInput", (handler) => {
      return handler(view, 0, view.state.doc.content.size, "x", () => {
        return view.state.tr.insertText("x");
      });
    }),
  ).toBe(true);
  const input = new InputEvent("beforeinput", {
    inputType: "deleteContentBackward",
    cancelable: true,
  });
  view.dom.dispatchEvent(input);
  expect(input.defaultPrevented).toBe(true);
  const cut = new ClipboardEvent("cut", { bubbles: true, cancelable: true });
  view.dom.dispatchEvent(cut);
  expect(cut.defaultPrevented).toBe(true);
  expect(editor.getJSON()).toEqual(before);
});

it("pastes below a selection containing a gadget", () => {
  const editor = editorWithGadget();
  editor.view.pasteText("pasted");
  expect(
    editor.state.doc.children.map((node) => {
      return node.type.name === "gadget" ? "gadget" : node.textContent;
    }),
  ).toEqual(["before", "gadget", "after", "pasted"]);
});

it.each(["Backspace", "Delete", "Enter"])(
  "keeps a gadget on %s over a range",
  (key) => {
    const editor = editorWithGadget();
    const before = editor.getJSON();
    const event = new KeyboardEvent("keydown", { key });
    expect(
      editor.view.someProp("handleKeyDown", (handler) => {
        return handler(editor.view, event);
      }),
    ).toBe(true);
    expect(editor.getJSON()).toEqual(before);
  },
);

it("ends composition and restores the range", async () => {
  const editor = editorWithGadget();
  const selection = editor.state.selection;
  editor.view.dom.dispatchEvent(
    new CompositionEvent("compositionstart", { bubbles: true }),
  );
  expect(editor.view.dom.contentEditable).toBe("false");
  await new Promise((resolve) => {
    return setTimeout(resolve, 0);
  });
  expect(editor.view.dom.contentEditable).toBe("true");
  expect(editor.state.selection.eq(selection)).toBe(true);
});

it("adds a line below a gadget on modified Enter", () => {
  const editor = editorWithGadget();
  editor.commands.setNodeSelection(8);
  const event = new KeyboardEvent("keydown", { key: "Enter", shiftKey: true });
  expect(
    editor.view.someProp("handleKeyDown", (handler) => {
      return handler(editor.view, event);
    }),
  ).toBe(true);
  expect(
    editor.state.doc.children.map((node) => {
      return node.type.name;
    }),
  ).toEqual(["paragraph", "gadget", "paragraph", "paragraph"]);
});

it("protects a gadget between selected text", () => {
  const editor = editorWithGadget();
  editor.commands.setTextSelection({
    from: 2,
    to: editor.state.doc.content.size - 2,
  });
  const before = editor.getJSON();
  const event = new KeyboardEvent("keydown", { key: "Backspace" });
  expect(
    editor.view.someProp("handleKeyDown", (handler) => {
      return handler(editor.view, event);
    }),
  ).toBe(true);
  expect(editor.getJSON()).toEqual(before);
});

it("refuses a locked block copy-drop but permits a move", () => {
  const editor = editorWithGadget();
  const locked = editor.schema.nodes.lockedBlock!.create({
    block: { type: "divider", id: "locked" },
  });
  const slice = new Slice(Fragment.from(locked), 0, 0);
  const event = new DragEvent("drop");
  const run = (moved: boolean) => {
    return editor.view.someProp("handleDrop", (handler) => {
      return handler(editor.view, event, slice, moved);
    });
  };
  expect(run(false)).toBe(true);
  expect(run(true)).toBeUndefined();
});

it("keeps an image between selected paragraphs when deleting", () => {
  const editor = editorWithGadget();
  editor.commands.setContent({
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "before" }] },
      { type: "image", attrs: { id: "picture", picture: null, alt: "" } },
      { type: "paragraph", content: [{ type: "text", text: "after" }] },
    ],
  });
  expect(editor.state.doc.child(1).type.name).toBe("image");
  editor.commands.setTextSelection({
    from: 2,
    to: editor.state.doc.content.size - 2,
  });
  const before = editor.getJSON();
  editor.view.someProp("handleKeyDown", (handler) => {
    return handler(
      editor.view,
      new KeyboardEvent("keydown", { key: "Backspace" }),
    );
  });
  expect(editor.getJSON()).toEqual(before);
});

it("warns when deleting a range containing a gadget", () => {
  const editor = editorWithGadget();
  const before = editor.getJSON();
  const warning = vi
    .spyOn(notifications, "notifyWarning")
    .mockImplementation(() => {});
  editor.view.someProp("handleKeyDown", (handler) => {
    return handler(
      editor.view,
      new KeyboardEvent("keydown", { key: "Delete" }),
    );
  });
  expect(editor.getJSON()).toEqual(before);
  expect(warning).toHaveBeenCalledOnce();
  warning.mockRestore();
});

it("does not repeat the warning for a held key and warns for phone deletion", () => {
  const editor = editorWithGadget();
  const warning = vi
    .spyOn(notifications, "notifyWarning")
    .mockImplementation(() => {});
  editor.view.dom.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "Backspace",
      repeat: true,
      bubbles: true,
    }),
  );
  expect(warning).not.toHaveBeenCalled();
  editor.view.dom.dispatchEvent(
    new InputEvent("beforeinput", {
      inputType: "deleteContentBackward",
      cancelable: true,
    }),
  );
  expect(warning).toHaveBeenCalledOnce();
  warning.mockRestore();
});

it.each([
  { key: "d", altKey: true },
  { key: "Backspace", altKey: true, ctrlKey: true },
])(
  "selects the following gadget for the macOS forward shortcut $key",
  (shortcut) => {
    const platform = vi
      .spyOn(navigator, "platform", "get")
      .mockReturnValue("MacIntel");
    const editor = editorWithGadget();
    editor.commands.setTextSelection(7);
    const event = new KeyboardEvent("keydown", shortcut);
    editor.view.someProp("handleKeyDown", (handler) => {
      return handler(editor.view, event);
    });
    expect(editor.state.selection).toMatchObject({
      from: 8,
      node: { type: { name: "gadget" } },
    });
    platform.mockRestore();
  },
);

function editorWithImage(): Editor {
  const editor = editorWithGadget();
  editor.commands.setContent({
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "before" }] },
      { type: "image", attrs: { id: "picture", picture: null, alt: "" } },
      { type: "paragraph", content: [{ type: "text", text: "after" }] },
    ],
  });
  editor.commands.setTextSelection({
    from: 2,
    to: editor.state.doc.content.size - 2,
  });
  return editor;
}

it.each(["gadget", "image"])(
  "warns once for %s range deletion in either direction",
  (type) => {
    const warning = vi
      .spyOn(notifications, "notifyWarning")
      .mockImplementation(() => {});
    const editor = type === "image" ? editorWithImage() : editorWithGadget();
    const before = editor.getJSON();
    ["Backspace", "Delete"].forEach((key) => {
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true }),
      );
      expect(editor.getJSON()).toEqual(before);
    });
    expect(warning).toHaveBeenCalledTimes(2);
    expect(warning).toHaveBeenCalledWith(
      "Nothing was deleted. To delete a chart, map or picture, select it by itself.",
    );
    warning.mockRestore();
  },
);

it("preserves a picture when typing and pastes after it without warning", () => {
  const warning = vi
    .spyOn(notifications, "notifyWarning")
    .mockImplementation(() => {});
  const editor = editorWithImage();
  const before = editor.getJSON();
  expect(
    editor.view.someProp("handleTextInput", (handler) => {
      return handler(editor.view, 2, editor.state.selection.to, "x", () => {
        return editor.state.tr;
      });
    }),
  ).toBe(true);
  expect(editor.getJSON()).toEqual(before);
  editor.view.pasteText("pasted");
  expect(
    editor.state.doc.children.map((node) => {
      return node.type.name === "image" ? "image" : node.textContent;
    }),
  ).toEqual(["before", "image", "after", "pasted"]);
  expect(warning).not.toHaveBeenCalled();
  warning.mockRestore();
});

it("deletes a selected picture without warning and restores it on undo", () => {
  const warning = vi
    .spyOn(notifications, "notifyWarning")
    .mockImplementation(() => {});
  const editor = editorWithImage();
  editor.commands.setNodeSelection(8);
  const before = editor.getJSON();
  editor.view.dispatch(closeHistory(editor.state.tr));
  editor.view.dom.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Delete", bubbles: true }),
  );
  expect(
    editor.state.doc.children.some((node) => {
      return node.type.name === "image";
    }),
  ).toBe(false);
  expect(warning).not.toHaveBeenCalled();
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.getJSON()).toEqual(before);
  warning.mockRestore();
});
