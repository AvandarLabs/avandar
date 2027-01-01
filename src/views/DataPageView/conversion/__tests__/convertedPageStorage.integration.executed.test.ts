/** Conversion and storage of saved Puck pages in Node. */
import { prop } from "@avandar/utils";
import { assert, describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { makeConversionResultFromAvaPageConfig } from "../makeConversionResultFromAvaPageConfig";
import {
  ALL_BLOCKS,
  DATASET_ID,
  makeConfig,
  makeOldPage,
} from "./makeAvaPageConfigs";

const FIELDS = {
  datasets: { [DATASET_ID]: ["county", "month", "cases"] },
  caseTypes: {},
};

function _expectStorageRoundTrip(document: DataPageDocument.T): void {
  expect(DataPageDocument.getStorageProblems(document)).toEqual([]);
  const stored: unknown = JSON.parse(JSON.stringify(document));
  const readBack = DataPageDocument.fromJson(stored, {
    isGadgetReadable: (block) => {
      return GadgetDescriptors.openBlock(block) !== undefined;
    },
  });
  expect(readBack).toStrictEqual({ status: "ready", document });
}

describe.each(Object.entries(ALL_BLOCKS))("%s", (_type, block) => {
  it("opens unchanged after JSON storage", () => {
    const config = makeConfig({ version: 5, content: [block] });
    const result = makeConversionResultFromAvaPageConfig({
      config,
      name: "P",
      fields: FIELDS,
    });

    assert(result.status === "converted", JSON.stringify(result));
    _expectStorageRoundTrip(result.document);
  });
});

describe("makeConversionResultFromAvaPageConfig", () => {
  it.each([undefined, 1, 2, 3, 4, 5])(
    "keeps chart ids on a page of version %s",
    (version) => {
      const result = makeConversionResultFromAvaPageConfig({
        config: makeOldPage(version),
        name: "P",
        fields: FIELDS,
      });

      assert(result.status === "converted", JSON.stringify(result));
      expect(
        DataPageDocument.getGadgetBlocks(result.document).map(prop("id")),
      ).toEqual(["top", "nested"]);
      _expectStorageRoundTrip(result.document);
    },
  );

  it("gives the same page every time", () => {
    const options = { config: makeOldPage(3), name: "P", fields: FIELDS };
    const result = makeConversionResultFromAvaPageConfig(options);

    assert(result.status === "converted", JSON.stringify(result));
    expect(makeConversionResultFromAvaPageConfig(options)).toStrictEqual(
      result,
    );
  });

  it("gives an empty page a deterministic blank paragraph, header and style", () => {
    const config = makeConfig({
      version: 5,
      content: [],
      root: {
        title: "",
        isSubtitleHidden: true,
        containerMaxWidth: { unit: "px", value: 700 },
      },
    });
    const options = { config, name: "Public health", fields: FIELDS };
    const result = makeConversionResultFromAvaPageConfig(options);

    assert(result.status === "converted", JSON.stringify(result));
    expect(result.document).toMatchObject({
      header: {
        title: "Public health",
        author: "Public Health",
        date: "2026-02-01",
      },
      style: { width: "narrow" },
      blocks: [{ type: "paragraph", id: expect.any(String), content: [] }],
    });
    expect(result.document.header).not.toHaveProperty("subtitle");
    expect(result.changes.map(prop("kind"))).toEqual([
      "header_text_hidden",
      "width_changed",
    ]);
    expect(makeConversionResultFromAvaPageConfig(options)).toStrictEqual(
      result,
    );
    _expectStorageRoundTrip(result.document);
  });
});
