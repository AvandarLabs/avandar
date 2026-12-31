// @vitest-environment happy-dom
import { propEq } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { BlockActionRunner } from "@/views/DataPageView/editor/BlockActions/BlockActionRunner";
import { BlockActions } from "@/views/DataPageView/editor/BlockActions/BlockActions";
import { openArea, selectNode } from "./canvasGestureFixtures";
import type { open } from "./canvasGestureFixtures";
import type { Editor } from "@tiptap/core";

function _choose(
  options: Pick<ReturnType<typeof open>, "editor" | "interactions"> & {
    id: string;
  },
): boolean {
  const { editor, interactions, id } = options;
  const action = BlockActions.all.find(propEq("id", id))!;
  return BlockActionRunner.run({ view: editor.view, interactions, action });
}

describe("what is said about a copy", () => {
  it.each([
    { isStacked: false, said: /^On the canvas area/ },
    { isStacked: true, said: /^Block 2 of 2$/ },
  ])(
    "says where a copy of an item is, stacked: $isStacked",
    ({ isStacked, said }) => {
      const page = openArea({ box: { x: 200, y: 40 }, layout: { isStacked } });
      selectNode({ editor: page.editor, position: page.position });

      _choose({ ...page, id: "duplicate" });

      expect(page.interactions.getSnapshot().announcement.text).toMatch(said);
    },
  );

  it("says that a copy of another block is below", () => {
    const page = openArea({ box: { x: 200, y: 40 } });
    selectNode({ editor: page.editor, position: page.find("end") });

    _choose({ ...page, id: "duplicate" });

    expect(page.interactions.getSnapshot().announcement.text).toBe(
      "Copy added below",
    );
  });
});

/** The entries that change a place, size or order that only places show. */
const PLACE_ENTRIES = [
  "widerColumn",
  "narrowerColumn",
  "taller",
  "shorter",
  "bringForward",
  "sendBack",
];

function _getOfferedIds(editor: Editor): string[] {
  const context = BlockActionRunner.getViewContext(editor.view)!;
  return BlockActions.all.flatMap((action) => {
    return action.getState(context) ? [action.id] : [];
  });
}

describe("the block menu while items are stacked", () => {
  it("leaves out what would change an item where nobody sees it", () => {
    const page = openArea({
      box: { x: 200, y: 40 },
      layout: { isStacked: true },
    });
    selectNode({ editor: page.editor, position: page.position });

    const offered = _getOfferedIds(page.editor);

    expect(offered).toEqual(["takeOffCanvas", "duplicate", "delete"]);
  });

  it("offers all of them where items have places", () => {
    const page = openArea({ box: { x: 200, y: 40 } });
    selectNode({ editor: page.editor, position: page.position });

    expect(_getOfferedIds(page.editor)).toEqual(
      expect.arrayContaining(PLACE_ENTRIES),
    );
  });

  it.each([false, true])(
    "offers a height for the area only where it shows, stacked: %s",
    (isStacked) => {
      const page = openArea({ box: { x: 200, y: 40 }, layout: { isStacked } });
      selectNode({ editor: page.editor, position: page.find("canvas-page-0") });

      expect(_getOfferedIds(page.editor).includes("taller")).toBe(!isStacked);
    },
  );

  it.each(PLACE_ENTRIES)("changes nothing when asked for %s", (id) => {
    const page = openArea({
      box: { x: 200, y: 40 },
      layout: { isStacked: true, hasNeighbor: true },
    });
    selectNode({
      editor: page.editor,
      position: id === "sendBack" ? page.find("item-page-0-1") : page.position,
    });
    const initialDoc = page.editor.state.doc;

    const didRun = _choose({ ...page, id });

    expect(didRun).toBe(false);
    expect(page.editor.state.doc).toBe(initialDoc);
  });
});
