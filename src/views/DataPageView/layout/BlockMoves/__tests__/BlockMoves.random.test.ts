import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { createChooser } from "$/models/DataPage/DataPageDocument/fixtures/createChooser";
import { makeRandomDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeRandomDataPage";
import { findLayoutBlocks } from "@/views/DataPageView/layout/fixtures/findLayoutBlocks";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { makeRandomMove } from "@/views/DataPageView/layout/fixtures/makeRandomMove";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

const PAGE_COUNT = 150;
const MOVES_PER_PAGE = 12;

/** The ids of everything but rows, boxes and blank lines, which come and go. */
function _getContentIds(doc: ProseMirrorNode): string[] {
  return findLayoutBlocks(doc)
    .filter(([position]) => {
      const node = doc.nodeAt(position)!;
      const isBlank = node.isTextblock && node.content.size === 0;
      return node.type.name !== "row" && !isBlank;
    })
    .map(([, id]) => {
      return id;
    })
    .toSorted();
}

describe("BlockMoves on random pages", () => {
  it("never loses, copies or damages what is on a page", () => {
    Array.from({ length: PAGE_COUNT }, (_, seed) => {
      const choose = createChooser(seed);
      const doc = LayoutPages.open(makeRandomDataPage({ seed }));
      const { tr } = EditorState.create({ doc });

      Array.from({ length: MOVES_PER_PAGE }, () => {
        makeRandomMove(tr, choose);
        tr.doc.check();
      });

      expect(_getContentIds(tr.doc), `Page ${seed}`).toEqual(
        _getContentIds(doc),
      );
    });
  });
});
