import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { makeFullDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeFullDataPage.ts";
import { makeRandomDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeRandomDataPage.ts";

describe("DataPageDocument fixtures", () => {
  it("returns independent mutable copies from makeFullDataPage", () => {
    const baseline = structuredClone(makeFullDataPage());
    const customGadget = { kind: "chart", settings: { label: "Initial" } };
    const first = makeFullDataPage();
    const custom = makeFullDataPage({ gadget: customGadget });

    first.header.title = "temporary change";
    first.filters[0]!.targets.push({ datasetId: "extra", columnName: "x" });
    const firstParagraph = first.blocks.find((block) => {
      return block.type === "paragraph" && block.id === "paragraph-1";
    });
    if (firstParagraph?.type === "paragraph") {
      const [run] = firstParagraph.content;
      if (run?.type === "text") {
        run.text = "mutated";
      }
    }
    const gadgets = DataPageDocument.getGadgetBlocks(first);
    (gadgets[0]!.settings as Record<string, unknown>).label = "changed";

    const customGadgets = DataPageDocument.getGadgetBlocks(custom);
    (customGadgets[0]!.settings as Record<string, unknown>).label = "edited";

    const second = makeFullDataPage();
    expect(second).toEqual(baseline);
    expect(DataPageDocument.getStorageProblems(second)).toEqual([]);
    expect(gadgets[1]!.settings).toEqual({ label: "Sample" });
    expect(customGadgets[1]!.settings).toEqual({ label: "Initial" });
    expect(customGadget.settings).toEqual({ label: "Initial" });
  });

  it("includes canvas wide mode and quote hint in makeFullDataPage across round trips", () => {
    const page = makeFullDataPage();
    const reopened = DataPageDocument.fromJson(
      JSON.parse(JSON.stringify(DataPageDocument.toJson(page))),
    );

    expect(reopened).toEqual({ status: "ready", document: page });
    if (reopened.status !== "ready") {
      throw new Error("Expected a readable page");
    }
    const blocks = DataPageDocument.getBlocks(reopened.document);
    expect(blocks).toContainEqual(
      expect.objectContaining({ type: "canvas", wide: true }),
    );
    expect(blocks).toContainEqual(
      expect.objectContaining({ type: "quote", hint: expect.any(String) }),
    );
  });

  it("generates wide rows and wide canvases in makeRandomDataPage", () => {
    const blocks = Array.from({ length: 100 }, (_, seed) => {
      return DataPageDocument.getBlocks(makeRandomDataPage({ seed }));
    }).flat();

    expect(blocks).toContainEqual(
      expect.objectContaining({ type: "row", wide: true }),
    );
    expect(blocks).toContainEqual(
      expect.objectContaining({ type: "canvas", wide: true }),
    );
  });
});
