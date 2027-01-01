/** Conversion of saved charts, maps, embedded content, and typed tables. */

import { assert, describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import {
  MAP,
  makeEmbed,
  makeMap,
  makeTable,
} from "../../__tests__/makeAvaPageConfigs";
import { convertGadgetBlock } from "../convertGadgetBlock";
import type { GenericBlock } from "../../upgradeStoredConfig/upgradeStoredConfig";

function _convert(block: GenericBlock): ReturnType<typeof convertGadgetBlock> {
  return convertGadgetBlock({
    block,
    getId: () => {
      return block.props.id;
    },
  });
}

describe("convertGadgetBlock", () => {
  it("keeps a map's saved view, legend, interaction, and height", () => {
    const { block } = _convert(
      makeMap({ id: "m1", heightPx: 640, showLegend: false }),
    );

    expect(block).toMatchObject({
      kind: "map",
      height: 640,
      hideName: true,
      settings: {
        mapId: MAP,
        showLegend: false,
        isInteractive: true,
        view: { type: "saved" },
      },
    });
  });

  it("stores a fractional map height at the nearest whole pixel", () => {
    const { block } = _convert(makeMap({ heightPx: 640.5 }));
    assert(block);
    const document = { ...DataPageDocument.makeEmpty(), blocks: [block] };
    const stored: unknown = JSON.parse(
      JSON.stringify(DataPageDocument.toJson(document)),
    );
    const reopened = DataPageDocument.fromJson(stored, {
      isGadgetReadable: (gadget) => {
        return GadgetDescriptors.openBlock(gadget) !== undefined;
      },
    });

    expect(DataPageDocument.getStorageProblems(document)).toEqual([]);
    assert(reopened.status === "ready");
    expect(DataPageDocument.getGadgetBlocks(reopened.document)).toMatchObject([
      { kind: "map", height: 641, settings: { mapId: MAP } },
    ]);
  });

  it.each([239.8, 1200.2])(
    "uses the legacy default for an out-of-range map height of %s",
    (heightPx) => {
      expect(_convert(makeMap({ heightPx })).block?.height).toBe(480);
    },
  );

  it("keeps a map's bookmarked viewpoint and disabled interaction", () => {
    const view = {
      type: "bookmark",
      bookmarkId: "00000000-0000-4000-8000-000000000003",
    };
    const { block } = _convert({
      type: "Map",
      props: { ...makeMap().props, view, isInteractive: false },
    });

    assert(block);
    expect(GadgetDescriptors.openBlock(block)?.sources.mapIds).toEqual([MAP]);
    expect(block.settings).toMatchObject({ view, isInteractive: false });
  });

  it("keeps the embedded content title for screen readers only", () => {
    const { block } = _convert(
      makeEmbed({
        id: "e1",
        title: "Vaccines by age",
        url: "https://example.org/a",
      }),
    );

    expect(block).toMatchObject({
      kind: "embed",
      name: "Vaccines by age",
      hideName: true,
      height: 480,
      settings: { url: "https://example.org/a" },
    });
  });

  it.each([
    { height: 190, expected: 200 },
    { height: 1201, expected: 1200 },
    { height: 410.8, expected: 411 },
    { height: Number.NaN, expected: 420 },
  ])(
    "stores $expected for an embed's saved height $height",
    ({ height, expected }) => {
      expect(_convert(makeEmbed({ height })).block?.height).toBe(expected);
    },
  );

  it("reports an unsupported embed URL and leaves an unconfigured embed", () => {
    const url = "file:///saved/report";
    const { block, changes } = _convert(makeEmbed({ id: "e1", url }));

    assert(block);
    expect(block.settings).toEqual({ url: "" });
    expect(GadgetDescriptors.openBlock(block)?.isReady).toBe(false);
    expect(changes).toEqual([
      {
        blockId: "e1",
        kind: "web_address",
        detail: expect.stringContaining(url),
      },
    ]);
  });

  it("shows no title above a typed table", () => {
    const { block } = _convert(makeTable({ id: "t1" }));

    expect(block).toEqual({
      type: "gadget",
      id: "t1",
      kind: "static_table",
      hideName: true,
      settings: {
        rows: [
          ["County", "Cases"],
          ["Kern", "12"],
        ],
        hasHeaderRow: true,
      },
    });
  });

  it("trims rows and cells and leaves out empty cells in a pipe-delimited table", () => {
    const { block } = _convert(
      makeTable({
        data: " Kern || 12 \r\n \n  Marin | 3 ",
        delimiter: "pipe",
        hasHeader: false,
      }),
    );

    expect(block?.settings).toEqual({
      rows: [
        ["Kern", "12"],
        ["Marin", "3"],
      ],
      hasHeaderRow: false,
    });
  });

  it("omits a table without rows", () => {
    const { block, changes } = _convert(makeTable({ data: " , \n , , " }));

    expect(block).toBeUndefined();
    expect(changes).toEqual([]);
  });
});
