import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { makeFullDataPage } from "$/models/DataPage/DataPageDocument/fixtures/makeFullDataPage.ts";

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
});
