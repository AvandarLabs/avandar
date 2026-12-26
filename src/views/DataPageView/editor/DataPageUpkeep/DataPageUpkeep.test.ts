// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { Selection } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createChooser } from "$/models/DataPage/DataPageDocument/fixtures/createChooser";
import { makeFullDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeFullDataPage";
import { makeRandomDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeRandomDataPage";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { cleanPastedHtml } from "@/views/DataPageView/editor/cleanPastedHtml/cleanPastedHtml";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { getDataPageBlockPosition } from "@/views/DataPageView/editor/getDataPageBlockPosition";
import { insertDataPageBlock } from "@/views/DataPageView/editor/insertDataPageBlock";
import { replaceDataPage } from "@/views/DataPageView/editor/replaceDataPage";
import type { Chooser } from "$/models/DataPage/DataPageDocument/fixtures/createChooser";
import type { Json } from "$/types/database.types";

const RANDOM_PAGE_COUNT = 40;
const EDITS_PER_PAGE = 25;

const editors: Editor[] = [];

afterEach(() => {
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

function _open(document_: DataPageDocument.T): Editor {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), DataPageUpkeep],
    content: DataPageEditorAdapter.toEditor(document_),
    editorProps: { transformPastedHTML: cleanPastedHtml },
  });
  editors.push(editor);
  return editor;
}

function _save(editor: Editor): DataPageDocument.T {
  return DataPageEditorAdapter.fromEditor(editor.getJSON());
}

type EditOptions = Readonly<{ editor: Editor; choose: Chooser }>;

function _selectRandomText({ editor, choose }: EditOptions): void {
  const { tr, doc } = editor.state;
  const from = choose.int(0, doc.content.size);
  editor.view.dispatch(
    tr.setSelection(
      Selection.near(doc.resolve(from), choose.chance(0.5) ? 1 : -1),
    ),
  );
}

/** Copies a stretch of the page through HTML, as the clipboard does. */
function _copyAndPaste({ editor, choose }: EditOptions): void {
  const { doc } = editor.state;
  const [from, to] = [0, 1]
    .map(() => {
      return choose.int(0, doc.content.size);
    })
    .sort((a, b) => {
      return a - b;
    }) as [number, number];
  const { dom } = editor.view.serializeForClipboard(doc.slice(from, to));
  _selectRandomText({ editor, choose });
  editor.view.pasteHTML(dom.innerHTML);
}

const EDITS: ReadonlyArray<(options: EditOptions) => void> = [
  ({ editor }) => {
    editor.view.dispatch(editor.state.tr.insertText("Fresno"));
  },
  ({ editor }) => {
    editor.commands.splitBlock();
  },
  ({ editor }) => {
    editor.commands.joinBackward();
  },
  ({ editor }) => {
    editor.commands.toggleHeading({ level: 2 });
  },
  ({ editor }) => {
    editor.commands.toggleBulletList();
  },
  ({ editor }) => {
    editor.commands.toggleBold();
  },
  ({ editor, choose }) => {
    const { doc, tr } = editor.state;
    const from = choose.int(0, doc.content.size);
    editor.view.dispatch(
      tr.deleteRange(from, Math.min(doc.content.size, from + 12)),
    );
  },
  _copyAndPaste,
  ({ editor, choose }) => {
    const { tr, selection } = editor.state;
    const position = getDataPageBlockPosition(selection);
    if (position !== undefined) {
      insertDataPageBlock(tr, {
        position,
        block: {
          type: "gadget",
          id: String(choose.int(0, 5)),
          kind: "sample",
          settings: {},
        },
      });
      editor.view.dispatch(tr);
    }
  },
];

describe("DataPageUpkeep", () => {
  // Seconds of work, and more on a busy machine.
  it(
    `leaves ${RANDOM_PAGE_COUNT} random pages storable after every edit`,
    { timeout: 30_000 },
    () => {
      const problems = Array.from({ length: RANDOM_PAGE_COUNT }, (_, seed) => {
        return seed;
      }).flatMap((seed) => {
        const choose = createChooser(seed);
        const editor = _open(makeRandomDataPage({ seed }));
        return Array.from({ length: EDITS_PER_PAGE }).flatMap(() => {
          _selectRandomText({ editor, choose });
          const edit = choose.int(0, EDITS.length - 1);
          EDITS[edit]!({ editor, choose });
          editor.state.doc.check();
          return DataPageDocument.getStorageProblems(_save(editor)).map(
            (problem) => {
              return `Page ${seed}, edit ${edit}: ${problem}`;
            },
          );
        });
      });

      expect(problems).toEqual([]);
    },
  );

  it("brings back the exact page when every edit is undone", () => {
    const editor = _open(makeFullDataPage());
    const before = _save(editor);
    const choose = createChooser(1);
    EDITS.forEach((edit) => {
      _selectRandomText({ editor, choose });
      edit({ editor, choose });
    });
    expect(_save(editor)).not.toEqual(before);

    Array.from({ length: 50 }).forEach(() => {
      editor.commands.undo();
    });

    expect(_save(editor)).toEqual(before);
  });

  it("changes only the block that someone types in", () => {
    const editor = _open(makeFullDataPage());
    const before = _save(editor);
    editor.commands.setTextSelection(1);
    editor.view.dispatch(editor.state.tr.insertText("Fresno"));

    expect(_save(editor).blocks.slice(1)).toEqual(before.blocks.slice(1));
    expect(_save(editor).blocks[0]).not.toEqual(before.blocks[0]);
  });

  it("gives the second half of a split paragraph its own id", () => {
    const editor = _open({
      ...DataPageDocument.makeEmpty(),
      blocks: [
        {
          type: "paragraph",
          id: "p",
          spaceAbove: 40,
          content: [{ type: "text", text: "Fresno Kern" }],
        },
      ],
    });
    editor.chain().setTextSelection(7).splitBlock().run();

    const [first, second] = _save(editor).blocks;
    expect(first).toMatchObject({ id: "p", spaceAbove: 40 });
    expect(second).not.toMatchObject({ id: "p" });
    expect(second).not.toHaveProperty("spaceAbove");
  });

  it("keeps a heading's id when someone adds a line above it", () => {
    const editor = _open({
      ...DataPageDocument.makeEmpty(),
      blocks: [
        {
          type: "heading",
          id: "h",
          level: 2,
          content: [{ type: "text", text: "Fresno" }],
        },
      ],
    });
    editor.chain().setTextSelection(1).splitBlock().run();

    const [first, second] = _save(editor).blocks;
    expect(first).not.toMatchObject({ id: "h" });
    expect(second).toMatchObject({ type: "heading", id: "h" });
  });

  it("never gives a new block an id that a locked block uses inside", () => {
    const editor = _open({
      ...DataPageDocument.makeEmpty(),
      blocks: [
        { type: "paragraph", id: "p", content: [] },
        {
          type: "row",
          id: "r",
          columns: [
            { id: "a", width: 600, blocks: [{ type: "divider", id: "d" }] },
            { id: "b", width: 600, blocks: [{ type: "divider", id: "e" }] },
          ],
        },
      ],
    });
    editor.view.pasteHTML(`<p data-tile-id="d">Fresno</p>`);

    expect(DataPageDocument.getStorageProblems(_save(editor))).toEqual([]);
  });

  it("gives the filters of a copied gadget ids of their own", () => {
    const page = makeFullDataPage();
    const [pageFilter] = page.filters;
    const gadget: DataPageDocument.Block = {
      type: "gadget",
      id: "gadget",
      kind: "sample",
      settings: {},
      ownFilters: [{ ...pageFilter!, id: "own" }],
    };
    // Reading a page locks a gadget that this version cannot draw.
    const lockedGadget: DataPageDocument.Block = {
      type: "unknown",
      raw: {
        ...gadget,
        id: "locked",
        ownFilters: [{ ...pageFilter!, id: "locked-own" }],
      } as Json,
    };
    const editor = _open({
      ...page,
      blocks: [
        gadget,
        lockedGadget,
        { type: "paragraph", id: "p", content: [] },
      ],
    });
    const before = _save(editor);
    const copies = [pageFilter!.id, "own", "locked-own"].map((id) => {
      return `<div data-page-gadget data-page-kind='"sample"' data-page-ownfilters='${JSON.stringify(
        [{ ...pageFilter!, id }],
      )}'></div>`;
    });
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    editor.view.pasteHTML(copies.join(""));

    const after = _save(editor);
    expect(DataPageDocument.getStorageProblems(after)).toEqual([]);
    expect(DataPageDocument.getGadgetBlocks(after)).toHaveLength(4);
    expect(after.filters).toEqual(before.filters);
    expect(after.blocks.slice(0, 2)).toEqual(before.blocks.slice(0, 2));
  });

  it("keeps the words of a link that a page cannot store", () => {
    const editor = _open(DataPageDocument.makeEmpty());
    // Text copied from any editor like this one is not cleaned before.
    editor.view.pasteHTML(
      `<p data-pm-slice="1 1 []">Call <a href="tel:+15551234">us</a></p>`,
    );

    expect(DataPageDocument.getStorageProblems(_save(editor))).toEqual([]);
    expect(_save(editor).blocks).toMatchObject([
      { type: "paragraph", content: [{ type: "text", text: "Call us" }] },
    ]);
  });

  it("drops a hint once someone writes there, and only there", () => {
    const editor = _open({
      ...DataPageDocument.makeEmpty(),
      blocks: [
        { type: "paragraph", id: "p", content: [], hint: "Say what changed" },
        {
          type: "paragraph",
          id: "q",
          content: [{ type: "text", text: "Kern" }],
          hint: "Say why",
        },
      ],
    });
    editor.commands.setTextSelection(1);
    editor.view.dispatch(editor.state.tr.insertText("Cases fell"));

    expect(_save(editor).blocks[0]).not.toHaveProperty("hint");
    expect(_save(editor).blocks[1]).toMatchObject({ hint: "Say why" });
  });

  it("never copies a locked block", () => {
    const editor = _open(makeFullDataPage());
    const lockedCount = () => {
      return editor.$nodes("lockedBlock")?.length;
    };
    const before = lockedCount();
    const { doc } = editor.state;
    const { dom } = editor.view.serializeForClipboard(
      doc.slice(0, doc.content.size),
    );
    editor.commands.setTextSelection(1);
    editor.view.pasteHTML(dom.innerHTML);

    expect(before).toBeGreaterThan(0);
    expect(lockedCount()).toBe(before);
  });

  it("puts another page in place of the open one in one undo step", () => {
    const editor = _open(DataPageDocument.makeEmpty());
    const before = _save(editor);
    replaceDataPage(editor, makeFullDataPage());
    expect(_save(editor).header).toEqual(makeFullDataPage().header);

    editor.commands.undo();
    expect(_save(editor)).toEqual(before);
  });
  it("keeps the original gadget ids when pasted above it", () => {
    const page = makeFullDataPage();
    const gadget: DataPageDocument.Block = {
      type: "gadget",
      id: "original",
      kind: "sample",
      settings: {},
      ownFilters: [{ ...page.filters[0]!, id: "original-filter" }],
    };
    const editor = _open({
      ...page,
      blocks: [{ type: "paragraph", id: "first", content: [] }, gadget],
    });
    const before = _save(editor).blocks[1];
    const node = editor.state.doc.lastChild!;
    const { dom } = editor.view.serializeForClipboard(
      editor.state.doc.slice(2, 2 + node.nodeSize),
    );
    editor.commands.setTextSelection(1);
    editor.view.pasteHTML(dom.innerHTML);
    expect(_save(editor).blocks.filter((block) => block.type === "gadget")).toHaveLength(2);
    expect(_save(editor).blocks.at(-1)).toEqual(before);
    expect(DataPageDocument.getStorageProblems(_save(editor))).toEqual([]);
  });

  it("undoes typing after replacement separately", () => {
    const editor = _open(DataPageDocument.makeEmpty());
    replaceDataPage(editor, makeFullDataPage());
    const replacement = _save(editor);
    editor.view.dispatch(editor.state.tr.insertText("typed"));
    editor.commands.undo();
    expect(_save(editor)).toEqual(replacement);
  });

  it("refuses insertion of a duplicate carried block", () => {
    const page = makeFullDataPage();
    const editor = _open(page);
    const locked = editor.$nodes("lockedBlock")![0]!;
    const block = locked.node.attrs.block as DataPageDocument.Block;
    const before = _save(editor);
    const { tr } = editor.state;
    insertDataPageBlock(tr, { block, position: 0 });
    editor.view.dispatch(tr);
    expect(_save(editor)).toEqual(before);
    expect(DataPageDocument.getStorageProblems(_save(editor))).toEqual([]);
  });

  it("refuses a copied row containing a carried block", () => {
    const page = makeFullDataPage();
    const row = page.blocks.find((block) => {
      return block.type === "row" && block.columns.some((column) => {
        return column.blocks.some((child) => child.type === "unknown");
      });
    })!;
    const editor = _open(page);
    const before = _save(editor);
    const { tr } = editor.state;
    insertDataPageBlock(tr, { block: row, position: 0 });
    editor.view.dispatch(tr);
    expect(_save(editor)).toEqual(before);
  });

  it("allows a new carried block with unique ids", () => {
    const editor = _open(DataPageDocument.makeEmpty());
    const block: DataPageDocument.Block = {
      type: "unknown",
      raw: { type: "future", id: "new" },
    };
    const { tr } = editor.state;
    insertDataPageBlock(tr, { block, position: 0 });
    editor.view.dispatch(tr);
    expect(_save(editor).blocks).toContainEqual(block);
    expect(DataPageDocument.getStorageProblems(_save(editor))).toEqual([]);
  });

  it("rejects a duplicate carried block when replacing an invalid blank", () => {
    const block: DataPageDocument.Block = { type: "unknown", raw: { type: "future", id: "carried" } };
    const editor = _open({ ...DataPageDocument.makeEmpty(), blocks: [
      { type: "paragraph", id: "blank", content: [] }, block,
    ] });
    const { tr } = editor.state;
    tr.setNodeAttribute(0, "spaceAbove", -1);
    insertDataPageBlock(tr, { block, position: 0 });
    editor.view.dispatch(tr);
    expect(_save(editor).blocks.filter((item) => item.type === "unknown")).toHaveLength(1);
  });

  it("allows replacing a blank with a carried block using its id", () => {
    const editor = _open({ ...DataPageDocument.makeEmpty(), blocks: [
      { type: "paragraph", id: "same", content: [] },
    ] });
    const block: DataPageDocument.Block = { type: "unknown", raw: { type: "future", id: "same" } };
    const { tr } = editor.state;
    insertDataPageBlock(tr, { block, position: 0 });
    editor.view.dispatch(tr);
    expect(_save(editor).blocks).toEqual([block]);
  });

  it("rejects a carried copy when the replaced blank shares its id", () => {
    const block: DataPageDocument.Block = { type: "unknown", raw: { type: "future", id: "same" } };
    const editor = _open({ ...DataPageDocument.makeEmpty(), blocks: [{ type: "paragraph", id: "same", content: [] }, block] });
    const { tr } = editor.state;
    insertDataPageBlock(tr, { block, position: 0 });
    editor.view.dispatch(tr);
    expect(_save(editor).blocks.filter((item) => item.type === "unknown")).toHaveLength(1);
  });

  it("rejects a carried gadget filter that conflicts with a page filter", () => {
    const page = makeFullDataPage();
    const filter = page.filters[0]!;
    const block: DataPageDocument.Block = { type: "unknown", raw: { type: "gadget", id: "locked-new", kind: "sample", settings: {}, ownFilters: [filter] } as Json };
    const editor = _open({ ...page, blocks: [{ type: "paragraph", id: "blank", content: [] }, { type: "gadget", id: "editable", kind: "sample", settings: {}, ownFilters: [filter] }] });
    const { tr } = editor.state;
    tr.setNodeAttribute(0, "spaceAbove", 2);
    insertDataPageBlock(tr, { block, position: 0 });
    editor.view.dispatch(tr);
    expect(_save(editor).blocks.some((item) => item.type === "unknown")).toBe(false);
    expect(DataPageDocument.getStorageProblems(_save(editor))).toEqual([]);
  });

});
