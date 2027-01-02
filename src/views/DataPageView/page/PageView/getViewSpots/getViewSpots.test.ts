import { expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { getViewSpots } from "./getViewSpots";

it("counts an omitted entry in a list while keeping a cleared entry", () => {
  const page = {
    ...DataPageDocument.makeEmpty(),
    header: { title: "Results" },
    blocks: [
      {
        type: "list" as const,
        id: "list",
        list: {
          ordered: false,
          items: [{ content: [], hint: "Write" }, { content: [] }],
        },
      },
    ],
  };
  expect(getViewSpots(page)).toEqual([{ place: "block", blockId: "list" }]);
  page.blocks[0]!.list.items.shift();
  expect(getViewSpots(page)).toEqual([]);
});
