import {
  DATA_PAGE_CONTAINER_SURFACES,
  DATA_PAGE_STYLE_TYPOGRAPHIES,
  DATA_PAGE_STYLE_WIDTHS,
} from "$/models/DataPage/DataPageDocument/DataPageDocument.constants.ts";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { createChooser } from "$/models/DataPage/DataPageDocument/fixtures/createChooser.ts";
import {
  makeRandomBlockBase,
  makeRandomFieldTarget,
  makeRandomFilter,
  makeRandomGadgetBlock,
  makeRandomImageBlock,
  makeRandomTextBlock,
  makeRandomUnknownBlock,
  maybe,
} from "$/models/DataPage/DataPageDocument/fixtures/randomDataPagePartsHelpers.ts";
import type { Chooser } from "$/models/DataPage/DataPageDocument/fixtures/createChooser.ts";

function _makeContainerBase(choose: Chooser) {
  return {
    ...makeRandomBlockBase(choose),
    type: "container" as const,
    surface: choose.oneOf(DATA_PAGE_CONTAINER_SURFACES),
    ...maybe(choose, () => {
      return { title: choose.oneOf(["", "Note"]), maxWidth: "wide" as const };
    }),
  };
}

type NestedOptions = { choose: Chooser; depth: number };

function _makeCellBlocks(options: NestedOptions): DataPageDocument.CellBlock[] {
  const { choose, depth } = options;
  return choose.list({
    min: 1,
    max: 3,
    make: (): DataPageDocument.CellBlock => {
      const make = choose.oneOf<() => DataPageDocument.CellBlock>([
        () => {
          return makeRandomTextBlock(choose);
        },
        () => {
          return makeRandomGadgetBlock(choose);
        },
        () => {
          return makeRandomImageBlock(choose);
        },
        () => {
          return makeRandomUnknownBlock(choose);
        },
        () => {
          return {
            ..._makeContainerBase(choose),
            blocks:
              depth < 2
                ? _makeCellBlocks({ choose, depth: depth + 1 })
                : [makeRandomTextBlock(choose)],
          };
        },
      ]);
      return make();
    },
  });
}

function _makeRowBlock(choose: Chooser): DataPageDocument.RowBlock {
  const widths = choose.oneOf([
    [600, 600],
    [400, 400, 400],
    [1, 1199],
    [417, 283, 500],
    [300, 300, 300, 300],
  ]);
  return {
    ...makeRandomBlockBase(choose),
    type: "row",
    ...maybe(choose, () => {
      return { wide: true as const };
    }),
    columns: widths.map((width) => {
      return {
        id: choose.id(),
        width,
        blocks: _makeCellBlocks({ choose, depth: 1 }),
      };
    }),
  };
}

function _makeCanvasBlock(choose: Chooser): DataPageDocument.CanvasBlock {
  return {
    ...makeRandomBlockBase(choose),
    type: "canvas",
    height: choose.int(1, 1200),
    ...maybe(choose, () => {
      return { wide: true as const };
    }),
    items: choose.list({
      min: 0,
      max: 3,
      make: () => {
        const width = choose.int(1, 1200);
        return {
          id: choose.id(),
          x: choose.int(0, 1200 - width),
          y: choose.int(0, 600),
          width,
          height: choose.int(1, 600),
          blocks: _makeCellBlocks({ choose, depth: 1 }),
        };
      },
    }),
  };
}

function _makeBlocks(options: NestedOptions): DataPageDocument.Block[] {
  const { choose, depth } = options;
  return choose.list({
    min: 1,
    max: depth === 0 ? 8 : 3,
    make: (): DataPageDocument.Block => {
      const make = choose.oneOf<() => DataPageDocument.Block>([
        () => {
          return _makeCellBlocks({ choose, depth: 1 })[0]!;
        },
        () => {
          return _makeRowBlock(choose);
        },
        () => {
          return _makeCanvasBlock(choose);
        },
        () => {
          return {
            ..._makeContainerBase(choose),
            blocks:
              depth < 2
                ? _makeBlocks({ choose, depth: depth + 1 })
                : [makeRandomTextBlock(choose)],
          };
        },
      ]);
      return make();
    },
  });
}

function _makeHeader(choose: Chooser): DataPageDocument.Header {
  return {
    title: choose.oneOf(["", "Weekly update"]),
    ...maybe(choose, () => {
      return { subtitle: "", cover: { picture: null, alt: "" } };
    }),
    ...maybe(choose, () => {
      return {
        hideTitle: true as const,
        author: "Dana",
        date: "2026-12-26",
        logo: { picture: { fileId: "logo" }, alt: "Our logo" },
      };
    }),
  };
}

/**
 * A valid page made of random blocks, the same one for the same seed. Tests
 * use thousands of them to show that something, such as storing a page or
 * opening it in the editor, never changes what a page holds.
 */
export function makeRandomDataPage(
  options: Readonly<{ seed: number }>,
): DataPageDocument.T {
  const choose = createChooser(options.seed);
  return {
    version: DataPageDocument.VERSION,
    header: _makeHeader(choose),
    style: {
      width: choose.oneOf(DATA_PAGE_STYLE_WIDTHS),
      theme: choose.oneOf(["default", "rose"] as const),
      typography: choose.oneOf(DATA_PAGE_STYLE_TYPOGRAPHIES),
    },
    filters: choose.list({
      min: 0,
      max: 3,
      make: () => {
        return makeRandomFilter(choose);
      },
    }),
    fieldLinks: choose.list({
      min: 0,
      max: 2,
      make: () => {
        return {
          id: choose.id(),
          fields: [
            makeRandomFieldTarget(choose),
            { ...makeRandomFieldTarget(choose), ignoreEnding: " County" },
          ],
        };
      },
    }),
    blocks: _makeBlocks({ choose, depth: 0 }),
  };
}
