// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  blockNames,
  columnsOf,
  createEditor,
  itemsOf,
  select,
  selectBlock,
  take,
} from "./copiedTextFixtures";
import type { TextRange } from "./copiedTextFixtures";

vi.mock("@/utils/notifications/notify", () => {
  return { notifySuccess: vi.fn() };
});

beforeAll(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
});

const PAGE_BLOCKS = ["canvasArea", "row", "container", "paragraph"];

const UNO_DOS = {
  bulletList: [{ listItem: ["uno"] }, { listItem: ["dos"] }],
};

function _bullets(...texts: string[]): object {
  return {
    bulletList: texts.map((text) => {
      return { listItem: [text] };
    }),
  };
}

/** What the written item holds, as the page starts out. */
const WRITTEN_ITEM = ["alpha", "omega", UNO_DOS, "tail"];

/** What is copied from the written item, and what it reads as once pasted. */
const ITEM_COPIES: ReadonlyArray<{
  name: string;
  range: TextRange;
  /** The lines that pasting at the end of a line `before` gives. */
  pasted: (before: string) => unknown[];
  /** What cutting it leaves above the last line of the written item. */
  left: unknown[];
}> = [
  {
    name: "a word",
    range: [
      ["alpha", 1],
      ["alpha", 3],
    ],
    pasted: (before) => {
      return [`${before}lp`];
    },
    left: ["aha", "omega", UNO_DOS],
  },
  {
    name: "one line",
    range: [
      ["alpha", 0],
      ["alpha", 5],
    ],
    pasted: (before) => {
      return [`${before}alpha`];
    },
    left: ["", "omega", UNO_DOS],
  },
  {
    name: "two lines",
    range: [
      ["alpha", 2],
      ["omega", 2],
    ],
    pasted: (before) => {
      return [`${before}pha`, "om"];
    },
    left: ["alega", UNO_DOS],
  },
  {
    name: "a line with a list",
    range: [
      ["omega", 2],
      ["uno", 2],
    ],
    pasted: (before) => {
      return [`${before}ega`, _bullets("un")];
    },
    left: ["alpha", "omo", _bullets("dos")],
  },
];

describe("BlockGuards when pasting text copied inside a canvas item", () => {
  it.each(ITEM_COPIES)(
    "pastes $name at the cursor in the same item",
    ({ range, pasted }) => {
      const editor = createEditor();
      select({ editor, range });
      const html = take({ editor, type: "copy" });
      select({
        editor,
        range: [
          ["tail", 4],
          ["tail", 4],
        ],
      });
      editor.view.pasteHTML(html);

      expect(blockNames(editor)).toEqual(PAGE_BLOCKS);
      expect(itemsOf(editor)).toEqual([
        ["alpha", "omega", UNO_DOS, ...pasted("tail")],
        ["beta"],
        [""],
      ]);
    },
  );

  it.each(ITEM_COPIES)(
    "pastes $name at the cursor in another item",
    ({ range, pasted }) => {
      const editor = createEditor();
      select({ editor, range });
      const html = take({ editor, type: "copy" });
      select({
        editor,
        range: [
          ["beta", 4],
          ["beta", 4],
        ],
      });
      editor.view.pasteHTML(html);

      expect(blockNames(editor)).toEqual(PAGE_BLOCKS);
      expect(itemsOf(editor)).toEqual([
        ["alpha", "omega", UNO_DOS, "tail"],
        pasted("beta"),
        [""],
      ]);
    },
  );

  it.each(ITEM_COPIES)(
    "pastes $name into a blank item",
    ({ range, pasted }) => {
      const editor = createEditor();
      select({ editor, range });
      const html = take({ editor, type: "copy" });
      select({
        editor,
        range: [
          ["", 0],
          ["", 0],
        ],
      });
      editor.view.pasteHTML(html);

      expect(blockNames(editor)).toEqual(PAGE_BLOCKS);
      expect(itemsOf(editor)).toEqual([
        ["alpha", "omega", UNO_DOS, "tail"],
        ["beta"],
        pasted(""),
      ]);
    },
  );

  it.each(ITEM_COPIES)(
    "pastes $name that was cut at the cursor",
    ({ range, pasted, left }) => {
      const editor = createEditor();
      select({ editor, range });
      const html = take({ editor, type: "cut" });
      select({
        editor,
        range: [
          ["tail", 4],
          ["tail", 4],
        ],
      });
      editor.view.pasteHTML(html);

      expect(blockNames(editor)).toEqual(PAGE_BLOCKS);
      expect(itemsOf(editor)).toEqual([
        [...left, ...pasted("tail")],
        ["beta"],
        [""],
      ]);
    },
  );

  it.each(ITEM_COPIES)(
    "pastes $name at the cursor in a column",
    ({ range, pasted }) => {
      const editor = createEditor();
      select({ editor, range });
      const html = take({ editor, type: "copy" });
      select({
        editor,
        range: [
          ["delta", 5],
          ["delta", 5],
        ],
      });
      editor.view.pasteHTML(html);

      expect(blockNames(editor)).toEqual(PAGE_BLOCKS);
      expect(columnsOf(editor)[1]).toEqual(pasted("delta"));
    },
  );

  it.each([
    {
      name: "a word",
      range: [
        ["gamma", 1],
        ["gamma", 3],
      ] as TextRange,
      pasted: ["deltaam"],
    },
    {
      name: "two lines",
      range: [
        ["gamma", 2],
        ["kappa", 2],
      ] as TextRange,
      pasted: ["deltamma", "ka"],
    },
    {
      name: "a line with a list",
      range: [
        ["kappa", 2],
        ["tres", 2],
      ] as TextRange,
      pasted: ["deltappa", _bullets("tr")],
    },
  ])(
    "pastes $name from a column into a column and an item",
    ({ range, pasted }) => {
      const editor = createEditor();
      select({ editor, range });
      const html = take({ editor, type: "copy" });
      select({
        editor,
        range: [
          ["delta", 5],
          ["delta", 5],
        ],
      });
      editor.view.pasteHTML(html);
      select({
        editor,
        range: [
          ["beta", 4],
          ["beta", 4],
        ],
      });
      editor.view.pasteHTML(html);

      expect(blockNames(editor)).toEqual(PAGE_BLOCKS);
      expect(columnsOf(editor)[1]).toEqual(pasted);
      expect(itemsOf(editor)[1]).toEqual(
        pasted.map((block) => {
          return typeof block === "string"
            ? block.replace("delta", "beta")
            : block;
        }),
      );
    },
  );

  it.each(["row", "canvasArea", "container"])(
    "pastes a whole %s below the area",
    (name) => {
      const editor = createEditor();
      const index = PAGE_BLOCKS.indexOf(name);
      const position = editor.state.doc.children
        .slice(0, index)
        .reduce((total, node) => {
          return total + node.nodeSize;
        }, 0);
      selectBlock({ editor, position });
      const html = take({ editor, type: "copy" });
      select({
        editor,
        range: [
          ["beta", 2],
          ["beta", 2],
        ],
      });
      editor.view.pasteHTML(html);

      expect(blockNames(editor)).toEqual([
        "canvasArea",
        name,
        ...PAGE_BLOCKS.slice(1),
      ]);
      expect(itemsOf(editor)[1]).toEqual(["beta"]);
    },
  );

  it("pastes lines from an item below a selected area", () => {
    const editor = createEditor();
    select({
      editor,
      range: [
        ["alpha", 2],
        ["omega", 2],
      ],
    });
    const html = take({ editor, type: "copy" });
    selectBlock({ editor, position: 0 });
    editor.view.pasteHTML(html);

    expect(blockNames(editor)).toEqual([
      "canvasArea",
      "paragraph",
      "paragraph",
      ...PAGE_BLOCKS.slice(1),
    ]);
    expect(itemsOf(editor)).toEqual([WRITTEN_ITEM, ["beta"], [""]]);
    expect(
      editor.state.doc.children.slice(1, 3).map((node) => {
        return node.textContent;
      }),
    ).toEqual(["pha", "om"]);
  });

  it("pastes a whole item as another item of the area", () => {
    const editor = createEditor();
    // The first item starts right inside the area.
    selectBlock({ editor, position: 1 });
    const html = take({ editor, type: "copy" });
    select({
      editor,
      range: [
        ["beta", 2],
        ["beta", 2],
      ],
    });
    editor.view.pasteHTML(html);

    expect(blockNames(editor)).toEqual(PAGE_BLOCKS);
    expect(itemsOf(editor)).toEqual([
      WRITTEN_ITEM,
      ["beta"],
      [""],
      WRITTEN_ITEM,
    ]);
  });
});
